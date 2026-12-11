#include "tests/cpp/concurrency_tests.cpp"
#include "registry.hpp"
namespace {
const bool registered = []() {
    pmtests::add("ConcurrencyAndFunctions.TestFunctionAndProc", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::ConcurrencyAndFunctions instance; instance.TestFunctionAndProc(); }, false);
    pmtests::add("ConcurrencyAndFunctions.TestRaceConditionWithLock", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::ConcurrencyAndFunctions instance; instance.TestRaceConditionWithLock(); }, false);
    pmtests::add("ConcurrencyAndFunctions.TestAsyncExecution", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::ConcurrencyAndFunctions instance; instance.TestAsyncExecution(); }, false);
    pmtests::add("AsyncExecutionExtended.AsyncArgumentSnapshot", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::AsyncExecutionExtended instance; instance.AsyncArgumentSnapshot(); }, false);
    pmtests::add("AsyncExecutionExtended.AsyncLoopAccumulator", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::AsyncExecutionExtended instance; instance.AsyncLoopAccumulator(); }, false);
    pmtests::add("AsyncExecutionExtended.NestedAsync", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::AsyncExecutionExtended instance; instance.NestedAsync(); }, false);
    pmtests::add("AsyncExecutionExtended.MultipleSyncs", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::AsyncExecutionExtended instance; instance.MultipleSyncs(); }, false);
    pmtests::add("AsyncExecutionExtended.AsyncWithLocks", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::AsyncExecutionExtended instance; instance.AsyncWithLocks(); }, false);
    pmtests::add("AsyncPerformance.CompareSyncVsAsyncTime", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::AsyncPerformance instance; instance.CompareSyncVsAsyncTime(); }, true);
    pmtests::add("MultiCoreScaling.ThreeThreads", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::MultiCoreScaling instance; instance.ThreeThreads(); }, true);
    pmtests::add("MultiCoreScaling.FourThreads", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::MultiCoreScaling instance; instance.FourThreads(); }, true);
    pmtests::add("MultiCoreScaling.FiveThreads", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::MultiCoreScaling instance; instance.FiveThreads(); }, true);
    pmtests::add("MultiCoreScaling.SixThreads", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::MultiCoreScaling instance; instance.SixThreads(); }, true);
    pmtests::add("MultiCoreScaling.SevenThreads", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::MultiCoreScaling instance; instance.SevenThreads(); }, true);
    pmtests::add("MultiCoreScaling.EightThreads", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::MultiCoreScaling instance; instance.EightThreads(); }, true);
    pmtests::add("MultiCoreScaling.NineThreads", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::MultiCoreScaling instance; instance.NineThreads(); }, true);
    pmtests::add("MultiCoreScaling.TenThreads", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::MultiCoreScaling instance; instance.TenThreads(); }, true);
    pmtests::add("MultiCoreScaling.ElevenThreads", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::MultiCoreScaling instance; instance.ElevenThreads(); }, true);
    pmtests::add("MultiCoreScaling.TwelveThreads", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::MultiCoreScaling instance; instance.TwelveThreads(); }, true);
    pmtests::add("MultiCoreScaling.ScalingReport", "concurrency", "tests/cpp/concurrency_tests.cpp", [](){ ParserTests::MultiCoreScaling instance; instance.ScalingReport(); }, true);
    return true;
}();
}
