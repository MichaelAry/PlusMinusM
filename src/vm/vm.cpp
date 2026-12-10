#include "plusminus/vm.hpp"
#include "plusminus/math.hpp"
#include "builtins.hpp"
#include <stdexcept>
#include <utility>

void VM::prepare(const std::vector<Command>& program) {
    symbols_.clear();
    prepared_.assign(program.size(), {});
    parallel_ = false;
    auto symbol = [&](const std::string& name) {
        return symbols_.try_emplace(name, symbols_.size()).first->second;
    };
    // Definitions are visible before execution, including forward references.
    // Preserve the last-definition-wins behavior of the original VM.
    for (const auto& c : program) {
        if (c.op == OpCode::FuncDef || c.op == OpCode::ProcDef) {
            if (c.target < 0 || static_cast<std::size_t>(c.target) >= program.size())
                throw std::runtime_error("Invalid function entry");
            FuncInfo info{c.params, static_cast<std::size_t>(c.target), {}};
            info.parameterSlots.reserve(c.params.size());
            for (const auto& p : c.params) info.parameterSlots.push_back(symbol(p));
            functions.insert_or_assign(c.name, std::move(info));
        }
    }
    for (std::size_t i = 0; i < program.size(); ++i) {
        const auto& c = program[i];
        auto& p = prepared_[i];
        if (c.op == OpCode::PushVar || c.op == OpCode::Store) p.symbol = symbol(c.name);
        if (c.op == OpCode::Call || c.op == OpCode::GoCall) {
            if (c.argc < 0) throw std::runtime_error("Negative argument count");
            auto f = functions.find(c.name);
            if (f != functions.end()) p.function = &f->second;
            if (c.op == OpCode::Call) {
                p.mathBuiltin = plusminus::math::resolve(c.name);
                p.builtin = p.mathBuiltin != plusminus::math::Builtin::None || isIoBuiltinName(c.name);
            }
            if (c.op == OpCode::GoCall) parallel_ = true;
        }
        if (c.op == OpCode::Lock || c.op == OpCode::Unlock) {
            auto& m = namedLocks[c.name];
            if (!m) m = std::make_unique<std::mutex>();
            p.namedLock = m.get();
        }
        if ((c.op == OpCode::Jmp || c.op == OpCode::Jz) &&
            (c.target < 0 || static_cast<std::size_t>(c.target) > program.size()))
            throw std::runtime_error("Invalid jump target");
        if (c.op == OpCode::MakeArray && c.argc < 0)
            throw std::runtime_error("Negative array literal size");
        if (static_cast<std::size_t>(c.op) >= OpcodeCount)
            throw std::runtime_error("Invalid opcode");
    }
    globals_.assign(symbols_.size(), nullptr);
    vars.reserve(symbols_.size());
}

double VM::run(const std::vector<Command>& program) {
    // All workers are joined by executeThread, including on exceptions.
    vars.clear();
    output.clear();
    functions.clear();
    namedLocks.clear();
    threads.clear();
    for (auto& counter : opcodeCounts) counter.store(0,std::memory_order_relaxed);
    traceSeen.store(0, std::memory_order_relaxed);
    traceThreadNext.store(0, std::memory_order_relaxed);
    traceEvents.clear();
    if (traceEnabled) traceEvents.reserve(TraceLimit);
    {
        std::lock_guard<std::mutex> lock(plotMutex);
        plotEvents.clear();
        rasterFrame.reset();
        numericSeries.reset();
        if (plotEvents.capacity() > plusminus::PlotEventLimit) plotEvents.shrink_to_fit();
    }
    plotThreadNext.store(0, std::memory_order_relaxed);
    plotDropped.store(0, std::memory_order_relaxed);
    prepare(program);
    return executeThread(program, nullptr, {});
}
