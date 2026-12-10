#include "plusminus/vm.hpp"
#include "builtins.hpp"
#include "plusminus/math.hpp"
#include <algorithm>
#include <cmath>
#include <exception>
#include <memory>
#include <mutex>
#include <stdexcept>
#include <string>
#include <thread>
#include <utility>
#include <vector>

double VM::executeThread(const std::vector<Command>& program, const FuncInfo* entry,
    std::vector<Value> arguments)
{
    std::vector<Value> stack;
    stack.reserve(64);
    std::deque<Frame> localStack;
    std::vector<Value*> active(globals_.size(), nullptr);
    std::size_t ip = entry ? entry->bodyStart : 0;
    const std::uint64_t traceThread = traceEnabled ? traceThreadNext.fetch_add(1, std::memory_order_relaxed) : 0;
    const std::uint64_t plotThread = plotThreadNext.fetch_add(1, std::memory_order_relaxed);
    std::array<std::uint64_t, OpcodeCount> localCounts{};

    // Each execution owns its child group. A worker's sync joins only its
    // descendants; the root's sync recursively waits for the entire tree.
    // Keeping ownership local prevents cyclic joins and lost grandchildren.
    std::vector<std::thread> workerChildren;
    auto& children = entry ? workerChildren : threads;
    std::vector<std::shared_ptr<std::exception_ptr>> childErrors;
    std::vector<std::mutex*> heldLocks;
    auto joinChildren = [&]() {
        for (auto& child : children) if (child.joinable()) child.join();
        children.clear();
        std::exception_ptr first;
        for (const auto& error : childErrors) if (*error && !first) first = *error;
        childErrors.clear();
        return first;
    };
    auto releaseLocks = [&]() {
        for (auto it = heldLocks.rbegin(); it != heldLocks.rend(); ++it) (*it)->unlock();
        heldLocks.clear();
    };
    auto flushCounts = [&]() {
        if (profileEnabled) for (std::size_t i = 0; i < OpcodeCount; ++i)
            if (localCounts[i]) opcodeCounts[i].fetch_add(localCounts[i], std::memory_order_relaxed);
    };
    auto base = [&]() -> std::size_t { return localStack.empty() ? 0 : localStack.back().stackBase; };
    auto require = [&](std::size_t n) {
        if (stack.size() - base() < n) throw std::runtime_error("Stack underflow");
    };
    auto popValue = [&]() -> Value {
        require(1);
        Value v = std::move(stack.back()); stack.pop_back(); return v;
    };
    auto popNum = [&]() {
        require(1);
        const Value& v = stack.back();
        if (v.isArray()) throw std::runtime_error("Expected number, got array");
        if (v.isString()) throw std::runtime_error("Expected number, got string");
        if (v.isComplex()) throw std::runtime_error("Expected real number, got complex number");
        const double n = v.getNum();
        stack.pop_back();
        return n;
    };
    auto binOp = [&](Value (*op)(const Value&, const Value&)) {
        require(2);
        auto& a = stack[stack.size()-2];
        a = op(a, stack.back());
        stack.pop_back();
    };
    auto realBinOp = [&](auto realOp, Value (*fallback)(const Value&, const Value&)) {
        require(2);
        auto& a = stack[stack.size()-2];
        const auto& b = stack.back();
        // Scalar arithmetic is by far the common case in numeric PM kernels.
        // Leave complex promotion and type errors to the canonical Math API.
        if (a.isReal() && b.isReal()) a.num = realOp(a.num, b.num);
        else a = fallback(a, b);
        stack.pop_back();
    };
    // Only the first binding of a name in a frame needs a map insertion.
    // All reads and updates use the active dense slot; return restores shadows.
    auto bindLocal = [&](std::size_t id, const std::string& name, Value value) {
        auto& frame = localStack.back();
        auto [it, inserted] = frame.locals.try_emplace(name, std::move(value));
        if (inserted) {
            frame.shadowed.emplace_back(id, active[id]);
            active[id] = &it->second;
        } else {
            it->second = std::move(value);
        }
    };
    auto pushFrame = [&](const FuncInfo& fn, std::size_t returnIp, std::size_t stackBase,
                         std::vector<Value>& source, std::size_t argBase, std::size_t count) {
        localStack.emplace_back();
        auto& frame = localStack.back();
        frame.returnIp = returnIp;
        frame.stackBase = stackBase;
        frame.locals.reserve(fn.params.size());
        frame.shadowed.reserve(fn.params.size());
        for (std::size_t k = 0; k < fn.params.size(); ++k)
            bindLocal(fn.parameterSlots[k], fn.params[k],
                      k < count ? std::move(source[argBase+k]) : Value(0.0));
    };
    auto popFrame = [&]() {
        for (auto it = localStack.back().shadowed.rbegin(); it != localStack.back().shadowed.rend(); ++it)
            active[it->first] = it->second;
        localStack.pop_back();
    };
    if (entry) {
        pushFrame(*entry, program.size(), 0, arguments, 0, arguments.size());
        arguments.clear();
    }
    auto execute = [&]() -> double {
    while (ip < program.size()) {
        const Command& c = program[ip];
        const auto& p = prepared_[ip];
        if (profileEnabled) ++localCounts[static_cast<std::size_t>(c.op)];
        if (traceEnabled) {
            const auto seen = traceSeen.fetch_add(1, std::memory_order_relaxed);
            if (seen < TraceLimit) {
                std::lock_guard<std::mutex> guard(traceMutex);
                traceEvents.push_back({ip, stack.size(),
                    static_cast<std::uint32_t>(c.op), traceThread});
            }
        }
        switch (c.op) {
        case OpCode::PushConst:
            if (c.isStr) stack.emplace_back(c.str);
            else stack.emplace_back(c.num);
            break;

        case OpCode::PushVar: {
            if (auto* value = active[p.symbol]) stack.push_back(*value);
            else {
                std::unique_lock<std::mutex> lock(varsMutex, std::defer_lock);
                if (parallel_) lock.lock();
                auto* global = globals_[p.symbol];
                if (global) stack.push_back(*global);
                else stack.emplace_back(0.0);
            }
            break;
        }

        case OpCode::Store: {
            Value value = popValue();
            if (auto* local = active[p.symbol]) *local = std::move(value);
            else {
                std::unique_lock<std::mutex> lock(varsMutex, std::defer_lock);
                if (parallel_) lock.lock();
                auto*& global = globals_[p.symbol];
                if (global) *global = std::move(value);
                else if (localStack.empty()) {
                    auto [it, inserted] = vars.try_emplace(c.name, std::move(value));
                    (void)inserted;
                    global = &it->second;
                } else {
                    // A missing global at the assignment point creates a
                    // local, as before. No shared lock is needed to bind it.
                    if (lock.owns_lock()) lock.unlock();
                    bindLocal(p.symbol, c.name, std::move(value));
                }
            }
            break;
        }

        case OpCode::MakeArray: {
            require(static_cast<std::size_t>(c.argc));
            auto arr = std::make_shared<std::vector<double>>(static_cast<std::size_t>(c.argc));
            for (int i = c.argc - 1; i >= 0; --i) (*arr)[static_cast<std::size_t>(i)] = popNum();
            stack.emplace_back(std::move(arr)); break;
        }
        case OpCode::MakeArraySized: {
            const auto size = checkedArraySize(popNum());
            stack.push_back(Value(std::make_shared<std::vector<double>>(size, 0.0))); break;
        }
        case OpCode::LoadIndex: {
            double idx = popNum();
            Value arrVal = popValue();
            if (!arrVal.isArray()) throw std::runtime_error("Not an array");
            std::unique_lock<std::mutex> arrayLock;
            if (parallel_) arrayLock = std::unique_lock<std::mutex>(arrayStripe(arrayStripes_, arrVal));
            const auto& arr = arrVal.arr;
            if (!std::isfinite(idx) || idx < 0 || idx >= static_cast<double>(arr->size())) throw std::runtime_error("Index out of bounds");
            stack.push_back(Value((*arr)[static_cast<std::size_t>(idx)])); break;
        }
        case OpCode::StoreIndex: {
            double val = popNum();
            double idx = popNum();
            Value arrVal = popValue();
            if (!arrVal.isArray()) throw std::runtime_error("Not an array");
            std::unique_lock<std::mutex> arrayLock;
            if (parallel_) arrayLock = std::unique_lock<std::mutex>(arrayStripe(arrayStripes_, arrVal));
            auto arr = arrVal.getArr();
            if (!std::isfinite(idx) || idx < 0 || idx >= static_cast<double>(arr->size())) throw std::runtime_error("Index out of bounds");
            (*arr)[static_cast<std::size_t>(idx)] = val; break;
        }

        case OpCode::Add: realBinOp([](double a, double b) { return a+b; }, plusminus::math::add); break;
        case OpCode::Sub: realBinOp([](double a, double b) { return a-b; }, plusminus::math::subtract); break;
        case OpCode::Mul: realBinOp([](double a, double b) { return a*b; }, plusminus::math::multiply); break;
        case OpCode::Div: realBinOp([](double a, double b) { return a/b; }, plusminus::math::divide); break;
        case OpCode::Mod: realBinOp([](double a, double b) { return std::fmod(a,b); }, plusminus::math::remainder); break;
        case OpCode::Pow:  binOp(plusminus::math::power); break;
        case OpCode::Less: realBinOp([](double a, double b) { return a<b ? 1.0 : 0.0; }, plusminus::math::less); break;
        case OpCode::Greater: realBinOp([](double a, double b) { return a>b ? 1.0 : 0.0; }, plusminus::math::greater); break;
        case OpCode::And: {
            Value b = popValue();
            Value a = popValue();
            stack.push_back(Value(plusminus::math::truthy(a) && plusminus::math::truthy(b) ? 1.0 : 0.0));
            break;
        }

        case OpCode::Call: {
            const auto argc = static_cast<std::size_t>(c.argc);
            require(argc);
            if (p.builtin) {
                BuiltinContext context{&output, &outputMutex, &plotEvents, &plotMutex,
                                       &plotDropped, plotThread, &arrayMutex, &rasterFrame,
                                       &numericSeries, parallel_, &arrayStripes_};
                if (!executeBuiltin(c, stack, context, p.mathBuiltin))
                    throw std::runtime_error("Unresolved built-in");
            } else if (p.function) {
                const auto argBase = stack.size() - argc;
                pushFrame(*p.function, ip+1, argBase, stack, argBase, argc);
                stack.resize(argBase);
                ip = p.function->bodyStart;
                continue;
            } else {
                // Preserve the existing permissive missing-function policy.
                for (std::size_t k = 0; k < argc; ++k) popNum();
                stack.emplace_back(0.0);
            }
            break;
        }

        case OpCode::FuncDef:
        case OpCode::ProcDef:
            // Уже зарегистрировано в pre-scan. Просто пропускаем.
            break;

        case OpCode::Return: {
            // A callee must never consume the caller's expression operands.
            const auto frameBase = base();
            Value ret = stack.size() > frameBase ? popValue() : Value(0.0);
            if (localStack.empty()) return ret.getNum();
            const auto returnIp = localStack.back().returnIp;
            stack.resize(frameBase);
            popFrame();
            if (entry && localStack.empty()) return ret.getNum();
            ip = returnIp;
            stack.push_back(std::move(ret));
            continue;
        }

        case OpCode::GoCall: {
            const auto argc = static_cast<std::size_t>(c.argc);
            require(argc);
            const auto argBase = stack.size() - argc;
            if (!p.function) { stack.resize(argBase); break; }
            std::vector<Value> args;
            args.reserve(argc);
            for (std::size_t k = argBase; k < stack.size(); ++k)
                args.push_back(std::move(stack[k]));
            stack.resize(argBase);
            const auto* function = p.function;
            // Allocate tracking storage before starting a joinable thread.
            auto error = std::make_shared<std::exception_ptr>();
            childErrors.push_back(error);
            try {
                children.emplace_back([this, &program, function, args = std::move(args), error]() mutable {
                    try { executeThread(program, function, std::move(args)); }
                    catch (...) { *error = std::current_exception(); }
                });
            } catch (...) {
                childErrors.pop_back();
                throw;
            }
            break;
        }

        case OpCode::Sync: {
            if (!heldLocks.empty() && !children.empty())
                throw std::runtime_error("sync while holding a named lock");
            if (auto error = joinChildren()) std::rethrow_exception(error);
            break;
        }
        case OpCode::Lock: {
            auto* m = p.namedLock;
            if (std::find(heldLocks.begin(), heldLocks.end(), m) != heldLocks.end())
                throw std::runtime_error("Named lock already held by this thread: " + c.name);
            // Reserve tracking before acquiring; allocation failure cannot
            // strand an acquired mutex.
            heldLocks.push_back(m);
            try { m->lock(); }
            catch (...) { heldLocks.pop_back(); throw; }
            break;
        }
        case OpCode::Unlock: {
            auto it = std::find(heldLocks.begin(), heldLocks.end(), p.namedLock);
            if (it == heldLocks.end())
                throw std::runtime_error("Named lock not held by this thread: " + c.name);
            (*it)->unlock();
            heldLocks.erase(it);
            break;
        }

        case OpCode::Jmp: ip = (size_t)c.target; continue;
        case OpCode::Jz: {
            Value condition = popValue();
            if (!plusminus::math::truthy(condition)) { ip = (size_t)c.target; continue; }
            break;
        }
        case OpCode::Pop: require(1); stack.pop_back(); break;
        case OpCode::Halt:
            ip = program.size();
            continue;
        }
        ++ip;
    }
    return stack.size() > base() ? stack.back().getNum() : 0.0;
    };
    double result;
    try {
        result = execute();
    } catch (...) {
        // Release locks BEFORE joining workers so an exception cannot strand
        // a child waiting for a mutex held by its failed parent.
        releaseLocks();
        (void)joinChildren();
        flushCounts();
        throw;
    }
    releaseLocks();
    auto error = joinChildren();
    flushCounts();
    if (error) std::rethrow_exception(error);
    return result;
}
