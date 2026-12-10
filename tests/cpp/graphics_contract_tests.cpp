#include "CppUnitTest.h"
#include "plusminus/api.hpp"
#include "plusminus/compiler.hpp"
#include "plusminus/vm.hpp"
#include <algorithm>
#include <cmath>
#include <complex>
#include <stdexcept>
#include <string>
#include <vector>
using namespace Microsoft::VisualStudio::CppUnitTestFramework;
namespace ParserTests {
namespace {
[[maybe_unused]] void near(const std::string& code,double expected){double actual=evaluate(code);if(!std::isfinite(actual)||std::abs(actual-expected)>1e-10*std::max(1.0,std::abs(expected)))throw std::runtime_error("Unexpected result for "+code+": "+std::to_string(actual));}
template<class F> void reject(F f){try{f();}catch(const std::runtime_error&){return;}throw std::runtime_error("Expected runtime error");}
[[maybe_unused]] void runtimeReject(const std::string& code){auto compiled=compileToCommands(code);VM vm;reject([&]{vm.run(compiled);});}
[[maybe_unused]] void compileReject(const std::string& code){try{compileToCommands(code);}catch(const CompileError&){return;}throw std::runtime_error("Expected CompileError");}
}
TEST_CLASS(GraphicsContract) {
public:
    TEST_METHOD(PlotKinds) { auto p=getPlots("plot(1,2);point(3,4);line(0,1,2,3);");Assert::AreEqual(std::size_t(3),p.size());Assert::IsTrue(p[0].kind==plusminus::PlotKind::Point&&p[1].kind==plusminus::PlotKind::Dot&&p[2].kind==plusminus::PlotKind::Line);Assert::AreEqual(3.0,p[2].y2); }
    TEST_METHOD(ClearOnlyVector) { VM vm;vm.run(compileToCommands("a=[7];emit_frame(1,1,a);point(1,1);clear();"));Assert::IsTrue(vm.plotEvents.empty()&&vm.rasterFrame.has_value()); }
    TEST_METHOD(FrameSnapshot) { VM vm;vm.run(compileToCommands("a=[1,256];emit_frame(2,1,a);a[0]=9;"));Assert::IsTrue(vm.rasterFrame.has_value());Assert::AreEqual(std::uint16_t(1),vm.rasterFrame->values.at(0)); }
    TEST_METHOD(SeriesSnapshot) { VM vm;vm.run(compileToCommands("a=[1,2];emit_series(2,a);a[0]=9;"));Assert::IsTrue(vm.numericSeries.has_value());Assert::AreEqual(1.0,vm.numericSeries->values.at(0)); }
    TEST_METHOD(FrameAndSeriesTogether) { VM vm;vm.run(compileToCommands("a=[1,2];emit_frame(2,1,a);emit_series(2,a);"));Assert::IsTrue(vm.rasterFrame.has_value()&&vm.numericSeries.has_value()); }
    TEST_METHOD(CaptureReset) { VM vm;vm.run(compileToCommands("a=[1];emit_frame(1,1,a);emit_series(1,a);point(1,1);"));vm.run(compileToCommands("1"));Assert::IsTrue(!vm.rasterFrame&&!vm.numericSeries&&vm.plotEvents.empty()); }
    TEST_METHOD(DuplicateFrame) { runtimeReject("a=[1];emit_frame(1,1,a);emit_frame(1,1,a);"); }
    TEST_METHOD(DuplicateSeries) { runtimeReject("a=[1];emit_series(1,a);emit_series(1,a);"); }
    TEST_METHOD(FrameWrongCount) { runtimeReject("a=[1];emit_frame(2,1,a);"); }
    TEST_METHOD(FrameNegativeValue) { runtimeReject("a=[-1];emit_frame(1,1,a);"); }
    TEST_METHOD(FrameFractionalValue) { runtimeReject("a=[1.5];emit_frame(1,1,a);"); }
    TEST_METHOD(FrameTooLargeValue) { runtimeReject("a=[65536];emit_frame(1,1,a);"); }
    TEST_METHOD(FrameFractionalDimension) { runtimeReject("a=[1];emit_frame(1.5,1,a);"); }
    TEST_METHOD(FrameWrongType) { runtimeReject("emit_frame(1,1,1);"); }
    TEST_METHOD(FrameWorkerRejected) { runtimeReject("proc f(){a=[1];emit_frame(1,1,a);}go f();sync;"); }
    TEST_METHOD(SeriesWorkerRejected) { runtimeReject("proc f(){a=[1];emit_series(1,a);}go f();sync;"); }
    TEST_METHOD(SeriesBadStride) { runtimeReject("a=[1];emit_series(0,a);"); }
    TEST_METHOD(SeriesNonFinite) { runtimeReject("a=[1/0];emit_series(1,a);"); }
    TEST_METHOD(SeriesMisaligned) { runtimeReject("a=[1,2,3];emit_series(2,a);"); }
    TEST_METHOD(PlotComplexRejected) { runtimeReject("plot(complex(1,1),2);"); }
    TEST_METHOD(PlotWrongArity) { runtimeReject("plot(1);"); }
    TEST_METHOD(RasterLittleEndian) { Assert::AreEqual(std::string("AAA0Ev//"),plusminus::rasterBase64(plusminus::makeRaster(3,1,{0,0x1234,65535}))); }
    TEST_METHOD(RasterPixelLimit) { auto frame=plusminus::makeRaster(900,600,std::vector<double>(540000,65535));Assert::AreEqual(std::size_t(540000),frame.values.size());reject([]{plusminus::makeRaster(900,601,{});}); }
    TEST_METHOD(SeriesValueLimit) { auto s=plusminus::makeSeries(16,std::vector<double>(8192,1));Assert::AreEqual(std::size_t(8192),s.values.size());reject([]{plusminus::makeSeries(1,std::vector<double>(8193));}); }
    TEST_METHOD(PlotLimit) { VM vm;vm.run(compileToCommands("i=0;while(i<50002){point(i,0);i=i+1;}"));Assert::AreEqual(plusminus::PlotEventLimit,vm.plotEvents.size());Assert::AreEqual(std::uint64_t(2),vm.plotDropped.load()); }
    TEST_METHOD(ThreadTags) { auto p=getPlots("proc f(x){point(x,0);}go f(1);go f(2);sync;");Assert::AreEqual(std::size_t(2),p.size());Assert::IsTrue(p[0].thread!=0&&p[1].thread!=0&&p[0].thread!=p[1].thread); }
};
}
