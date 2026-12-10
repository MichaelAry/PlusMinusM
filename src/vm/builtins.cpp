#include "builtins.hpp"
#include "plusminus/math.hpp"
#include <cmath>
#include <limits>
#include <utility>
#include <mutex>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

namespace {

std::unique_lock<std::mutex> lockArray(BuiltinContext& context, const Value& value) {
    if (!context.parallel) return {};
    return std::unique_lock<std::mutex>(context.arrayStripes ? arrayStripe(*context.arrayStripes, value) : *context.arraysMutex);
}

double popReal(std::vector<Value>& stack, const char* name) {
    if (stack.empty()) throw std::runtime_error(std::string("Stack underflow in ") + name);
    Value value = std::move(stack.back());
    stack.pop_back();
    if (value.isArray()) throw std::runtime_error(std::string(name) + " expects numeric coordinates");
    if (value.isString()) throw std::runtime_error(std::string(name) + " expects numeric coordinates");
    if (value.isComplex()) throw std::runtime_error(std::string(name) + " expects real coordinates");
    return value.getNum();
}

void pushPlot(BuiltinContext& context, plusminus::PlotKind kind,
              double x, double y, double x2 = 0.0, double y2 = 0.0) {
    if (context.plots == nullptr || context.plotsMutex == nullptr) return;
    // The size check must happen under the same mutex as push_back: several
    // VM threads append concurrently.
    std::lock_guard<std::mutex> lock(*context.plotsMutex);
    if (context.plots->size() >= plusminus::PlotEventLimit) {
        if (context.droppedPlots) context.droppedPlots->fetch_add(1, std::memory_order_relaxed);
        return;
    }
    context.plots->push_back(plusminus::PlotEvent{kind, x, y, x2, y2, context.threadId});
}

} // namespace

std::size_t checkedArraySize(double size) {
    // The exclusive power-of-two bound is representable even when size_t's
    // maximum rounds upward when converted to double.
    if (!std::isfinite(size) || size < 0 ||
        size >= std::ldexp(1.0, std::numeric_limits<std::size_t>::digits))
        throw std::runtime_error("Invalid array size");
    const auto count = static_cast<std::size_t>(size);
    if (count > std::vector<double>().max_size())
        throw std::runtime_error("Array size exceeds container limit");
    return count;
}

bool isIoBuiltinName(const std::string& name) {
    return name == "print" || name == "resize" ||
        name == "len" || name == "emit_frame" || name == "emit_series" ||
        name == "plot" || name == "point" || name == "line" || name == "clear";
}

bool executeBuiltin(const Command& c, std::vector<Value>& stack,
                    BuiltinContext& context, plusminus::math::Builtin mathBuiltin) {
    // All non-trivial mathematics (including complex arithmetic) lives in the
    // Math library; this file only handles I/O, arrays and drawing.
    if (plusminus::math::executeResolved(mathBuiltin, c.name, stack, static_cast<std::size_t>(c.argc))) return true;

    if (c.name == "print") {
        std::vector<Value> args(c.argc);
        for (int i = c.argc - 1; i >= 0; --i) {
            if (stack.empty()) throw std::runtime_error("Stack underflow in print");
            args[i] = std::move(stack.back()); stack.pop_back();
        }
        std::ostringstream oss;
        for (size_t i = 0; i < args.size(); ++i) {
            const Value& arg = args[i];
            if (arg.isString()) oss << arg.str;
            else if (arg.isComplex()) oss << plusminus::math::formatComplex(arg.getComplex());
            else if (arg.isArray()) {
                auto lock = lockArray(context, arg);
                oss << "[";
                const auto& a = *arg.arr;
                for (size_t j = 0; j < a.size(); ++j) {
                    oss << a[j];
                    if (j + 1 < a.size()) oss << ", ";
                }
                oss << "]";
            }
            else oss << arg.getNum();
            if (i + 1 < args.size()) {
                if (!arg.isString() || arg.str.empty() || arg.str.back() != ' ') oss << " ";
            }
        }
        {
            std::lock_guard<std::mutex> lock(*context.outputMutex);
            *context.output += oss.str() + "\n";
        }
        stack.push_back(Value(0.0));
        return true;
    }

    if (c.name == "resize") {
        if (c.argc != 2) throw std::runtime_error("resize expects 2 args");
        double newSize = popReal(stack, "resize");
        if (stack.empty()) throw std::runtime_error("Stack underflow in resize");
        Value arrVal = std::move(stack.back()); stack.pop_back();
        if (!arrVal.isArray()) throw std::runtime_error("resize expects an array");
        auto lock = lockArray(context, arrVal);
        arrVal.arr->resize(checkedArraySize(newSize), 0.0);
        stack.push_back(Value(0.0));
        return true;
    }

    if (c.name == "len") {
        if (c.argc != 1) throw std::runtime_error("len expects 1 arg");
        if (stack.empty()) throw std::runtime_error("Stack underflow in len");
        Value arg = std::move(stack.back()); stack.pop_back();
        if (!arg.isArray()) throw std::runtime_error("len expects an array");
        auto lock = lockArray(context, arg);
        stack.push_back(Value(static_cast<double>(arg.arr->size())));
        return true;
    }

    // Emit one immutable snapshot per type; main thread only.
    if (c.name == "emit_frame" || c.name == "emit_series") {
        const bool frame = c.name == "emit_frame";
        const int expected = frame ? 3 : 2;
        if (c.argc != expected || stack.size() < static_cast<std::size_t>(expected))
            throw std::runtime_error(c.name + " invalid argument count");
        if (context.threadId != 0 || !context.arraysMutex || !context.plotsMutex ||
            !context.raster || !context.series)
            throw std::runtime_error(c.name + " requires the main VM thread");
        Value data = std::move(stack.back()); stack.pop_back();
        if (!data.isArray()) throw std::runtime_error(c.name + " expects an array");
        const double n = popReal(stack, c.name.c_str());
        const double w = frame ? popReal(stack, c.name.c_str()) : 0;
        auto arrayLock = lockArray(context, data);
        std::lock_guard<std::mutex> captureLock(*context.plotsMutex);
        if (frame) {
            if (*context.raster) throw std::runtime_error("emit_frame already called");
            *context.raster = plusminus::makeRaster(w, n, *data.arr);
        } else {
            if (*context.series) throw std::runtime_error("emit_series already called");
            *context.series = plusminus::makeSeries(n, *data.arr);
        }
        stack.push_back(Value(0.0));
        return true;
    }

    // Drawing primitives. Arguments are real coordinates; the emitted event is
    // tagged with the calling VM thread so the UI can colour curves by thread.
    if (c.name == "plot") {
        if (c.argc != 2) throw std::runtime_error("plot expects 2 args: x, y");
        const double y = popReal(stack, "plot");
        const double x = popReal(stack, "plot");
        pushPlot(context, plusminus::PlotKind::Point, x, y);
        stack.push_back(Value(0.0));
        return true;
    }

    if (c.name == "point") {
        if (c.argc != 2) throw std::runtime_error("point expects 2 args: x, y");
        const double y = popReal(stack, "point");
        const double x = popReal(stack, "point");
        pushPlot(context, plusminus::PlotKind::Dot, x, y);
        stack.push_back(Value(0.0));
        return true;
    }

    if (c.name == "line") {
        if (c.argc != 4) throw std::runtime_error("line expects 4 args: x1, y1, x2, y2");
        const double y2 = popReal(stack, "line");
        const double x2 = popReal(stack, "line");
        const double y1 = popReal(stack, "line");
        const double x1 = popReal(stack, "line");
        pushPlot(context, plusminus::PlotKind::Line, x1, y1, x2, y2);
        stack.push_back(Value(0.0));
        return true;
    }

    if (c.name == "clear") {
        if (c.argc != 0) throw std::runtime_error("clear expects no arguments");
        if (context.plots != nullptr && context.plotsMutex != nullptr) {
            std::lock_guard<std::mutex> lock(*context.plotsMutex);
            context.plots->clear();
            if (context.droppedPlots) context.droppedPlots->store(0, std::memory_order_relaxed);
        }
        stack.push_back(Value(0.0));
        return true;
    }

    return false;
}
