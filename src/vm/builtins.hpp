#pragma once
// Internal VM implementation detail: not part of PlusMinus's public API.
#include "plusminus/bytecode.hpp"
#include "plusminus/plot.hpp"
#include "plusminus/raster.hpp"
#include "plusminus/value.hpp"
#include "plusminus/math.hpp"
#include <atomic>
#include <array>
#include <functional>
#include <cstdint>
#include <mutex>
#include <string>
#include <vector>

// Shared state passed to built-ins from the executor. The plot buffer and its
// mutex let a worker thread emit drawing primitives without touching the VM's
// internal members directly.
struct BuiltinContext {
    std::string* output = nullptr;
    std::mutex* outputMutex = nullptr;
    std::vector<plusminus::PlotEvent>* plots = nullptr;
    std::mutex* plotsMutex = nullptr;
    std::atomic<std::uint64_t>* droppedPlots = nullptr;
    std::uint64_t threadId = 0;
    std::mutex* arraysMutex = nullptr;
    std::optional<plusminus::RasterFrame>* raster = nullptr;
    std::optional<plusminus::NumericSeries>* series = nullptr;
    bool parallel = true;
    std::array<std::mutex, 64>* arrayStripes = nullptr;
};

// Execute a built-in language function and mutate the VM value stack.
// Returns false when the name is not a built-in and should be resolved by VM.
bool executeBuiltin(const Command& command, std::vector<Value>& stack,
                    BuiltinContext& context, plusminus::math::Builtin mathBuiltin);

// Shared checked conversion for declaration and resize. Fractional sizes retain
// the existing truncation rule; negative/nonfinite/unrepresentable sizes fail.
std::size_t checkedArraySize(double size);
bool isIoBuiltinName(const std::string& name);

// Arrays are shared by identity, not variable name. All aliases select
// exactly the same stripe, including resize/len/print and raster snapshots.
inline std::mutex& arrayStripe(std::array<std::mutex, 64>& stripes, const Value& value) {
    const auto hash = std::hash<const void*>{}(value.arr.get());
    return stripes[(hash >> 4) % stripes.size()];
}
