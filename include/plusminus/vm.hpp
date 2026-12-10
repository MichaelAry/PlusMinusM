#pragma once
#include "plusminus/value.hpp"
#include "plusminus/bytecode.hpp"
#include "plusminus/plot.hpp"
#include "plusminus/raster.hpp"
#include "plusminus/math.hpp"
#include <cstddef>
#include <deque>
#include <exception>
#include <array>
#include <atomic>
#include <cstdint>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <unordered_map>
#include <vector>

class VM {
public:
    std::unordered_map<std::string, Value> vars;
    std::string output;

    struct FuncInfo {
        std::vector<std::string> params;
        size_t bodyStart;
        std::vector<std::size_t> parameterSlots;
    };
    struct Frame {
        std::unordered_map<std::string, Value> locals;
        size_t returnIp;
        std::size_t stackBase = 0;
        std::vector<std::pair<std::size_t, Value*>> shadowed;
    };

    std::unordered_map<std::string, FuncInfo> functions;
    std::vector<std::thread> threads;
    std::unordered_map<std::string, std::unique_ptr<std::mutex>> namedLocks;

    // Мьютексы для защиты общего состояния
    std::mutex varsMutex;    // защищает vars
    std::mutex outputMutex;  // защищает output
    // Legacy public mutex members retained for source compatibility; the
    // execution plan and child groups no longer require these locks.
    std::mutex threadsMutex;
    std::mutex locksMutex;

    bool profileEnabled = false;
    static constexpr std::size_t OpcodeCount = static_cast<std::size_t>(OpCode::Halt) + 1;
    std::array<std::atomic<std::uint64_t>, OpcodeCount> opcodeCounts{};

    struct TraceEvent {
        std::size_t ip, stackDepth;
        std::uint32_t opcode;
        std::uint64_t thread;
    };
    bool traceEnabled = false;
    static constexpr std::size_t TraceLimit = 5000;
    std::atomic<std::uint64_t> traceSeen{0};
    std::atomic<std::uint64_t> traceThreadNext{0};
    std::mutex traceMutex;
    std::vector<TraceEvent> traceEvents;

    // Thread-tagged drawing primitives. Each executeThread() call receives a
    // stable ordinal, so the renderer can colour one curve per worker.
    // Legacy capture/embedding mutex; VM arrays use alias-aware stripes.
    std::mutex arrayMutex;
    std::mutex plotMutex;
    std::optional<plusminus::RasterFrame> rasterFrame;
    std::optional<plusminus::NumericSeries> numericSeries;
    std::vector<plusminus::PlotEvent> plotEvents;
    std::atomic<std::uint64_t> plotThreadNext{0};
    std::atomic<std::uint64_t> plotDropped{0};

    double run(const std::vector<Command>& program);

private:
    struct PreparedInstruction {
        std::size_t symbol = 0;
        const FuncInfo* function = nullptr;
        bool builtin = false;
        plusminus::math::Builtin mathBuiltin = plusminus::math::Builtin::None;
        std::mutex* namedLock = nullptr;
    };
    std::unordered_map<std::string, std::size_t> symbols_;
    std::vector<PreparedInstruction> prepared_;
    // Pointers to existing unordered_map nodes remain stable across rehash.
    // Null means the variable has not been created, which is significant for
    // the language's dynamic lookup and assignment rules.
    std::vector<Value*> globals_;
    bool parallel_ = false;
    std::array<std::mutex, 64> arrayStripes_;
    void prepare(const std::vector<Command>& program);
    double executeThread(const std::vector<Command>& program, const FuncInfo* entry,
        std::vector<Value> arguments);
};
