#include "tests/cpp/graphics_contract_tests.cpp"
#include "registry.hpp"
namespace {
const bool registered = []() {
    pmtests::add("GraphicsContract.PlotKinds", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.PlotKinds(); }, false);
    pmtests::add("GraphicsContract.ClearOnlyVector", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.ClearOnlyVector(); }, false);
    pmtests::add("GraphicsContract.FrameSnapshot", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.FrameSnapshot(); }, false);
    pmtests::add("GraphicsContract.SeriesSnapshot", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.SeriesSnapshot(); }, false);
    pmtests::add("GraphicsContract.FrameAndSeriesTogether", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.FrameAndSeriesTogether(); }, false);
    pmtests::add("GraphicsContract.CaptureReset", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.CaptureReset(); }, false);
    pmtests::add("GraphicsContract.DuplicateFrame", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.DuplicateFrame(); }, false);
    pmtests::add("GraphicsContract.DuplicateSeries", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.DuplicateSeries(); }, false);
    pmtests::add("GraphicsContract.FrameWrongCount", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.FrameWrongCount(); }, false);
    pmtests::add("GraphicsContract.FrameNegativeValue", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.FrameNegativeValue(); }, false);
    pmtests::add("GraphicsContract.FrameFractionalValue", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.FrameFractionalValue(); }, false);
    pmtests::add("GraphicsContract.FrameTooLargeValue", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.FrameTooLargeValue(); }, false);
    pmtests::add("GraphicsContract.FrameFractionalDimension", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.FrameFractionalDimension(); }, false);
    pmtests::add("GraphicsContract.FrameWrongType", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.FrameWrongType(); }, false);
    pmtests::add("GraphicsContract.FrameWorkerRejected", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.FrameWorkerRejected(); }, false);
    pmtests::add("GraphicsContract.SeriesWorkerRejected", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.SeriesWorkerRejected(); }, false);
    pmtests::add("GraphicsContract.SeriesBadStride", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.SeriesBadStride(); }, false);
    pmtests::add("GraphicsContract.SeriesNonFinite", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.SeriesNonFinite(); }, false);
    pmtests::add("GraphicsContract.SeriesMisaligned", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.SeriesMisaligned(); }, false);
    pmtests::add("GraphicsContract.PlotComplexRejected", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.PlotComplexRejected(); }, false);
    pmtests::add("GraphicsContract.PlotWrongArity", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.PlotWrongArity(); }, false);
    pmtests::add("GraphicsContract.RasterLittleEndian", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.RasterLittleEndian(); }, false);
    pmtests::add("GraphicsContract.RasterPixelLimit", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.RasterPixelLimit(); }, false);
    pmtests::add("GraphicsContract.SeriesValueLimit", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.SeriesValueLimit(); }, false);
    pmtests::add("GraphicsContract.PlotLimit", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.PlotLimit(); }, false);
    pmtests::add("GraphicsContract.ThreadTags", "graphics_contract", "tests/cpp/graphics_contract_tests.cpp", [](){ ParserTests::GraphicsContract instance; instance.ThreadTags(); }, false);
    return true;
}();
}
