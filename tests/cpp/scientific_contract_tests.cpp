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
TEST_CLASS(ScientificContract) {
public:
    TEST_METHOD(Origin) { near("func escape(cx,cy,n){z=complex(0,0);c=complex(cx,cy);k=0;while(k<n && abs(z)<2){z=z*z+c;k=k+1;}return k;}escape(0,0,32)", 32); }
    TEST_METHOD(PeriodTwo) { near("func escape(cx,cy,n){z=complex(0,0);c=complex(cx,cy);k=0;while(k<n && abs(z)<2){z=z*z+c;k=k+1;}return k;}escape(-1,0,32)", 32); }
    TEST_METHOD(Exterior) { near("func escape(cx,cy,n){z=complex(0,0);c=complex(cx,cy);k=0;while(k<n && abs(z)<2){z=z*z+c;k=k+1;}return k;}escape(3,0,32)", 1); }
    TEST_METHOD(ImaginaryExterior) { near("func escape(cx,cy,n){z=complex(0,0);c=complex(cx,cy);k=0;while(k<n && abs(z)<2){z=z*z+c;k=k+1;}return k;}escape(0,3,32)", 1); }
    TEST_METHOD(BoundaryAtTwo) { near("func escape(cx,cy,n){z=complex(0,0);c=complex(cx,cy);k=0;while(k<n && abs(z)<2){z=z*z+c;k=k+1;}return k;}escape(2,0,32)", 1); }
    TEST_METHOD(ZeroIterationBudget) { near("func escape(cx,cy,n){z=complex(0,0);c=complex(cx,cy);k=0;while(k<n && abs(z)<2){z=z*z+c;k=k+1;}return k;}escape(3,0,0)", 0); }
    TEST_METHOD(ConjugateSymmetry) { for(int a=-8;a<=4;++a)for(int b=0;b<=8;++b){auto x=std::to_string(a/4.0),y=std::to_string(b/4.0);auto base=std::string("func escape(cx,cy,n){z=complex(0,0);c=complex(cx,cy);k=0;while(k<n && abs(z)<2){z=z*z+c;k=k+1;}return k;}");Assert::AreEqual(evaluate(base+"escape("+x+","+y+",40)"),evaluate(base+"escape("+x+",-"+y+",40)"));} }
    TEST_METHOD(IndependentComplexOracle) { for(int a=-8;a<=4;++a)for(int b=-5;b<=5;++b){std::complex<double> c(a/4.0,b/4.0),z(0,0);int k=0;while(k<40&&std::abs(z)<2){z=z*z+c;++k;}near(std::string("func escape(cx,cy,n){z=complex(0,0);c=complex(cx,cy);k=0;while(k<n && abs(z)<2){z=z*z+c;k=k+1;}return k;}")+"escape("+std::to_string(a/4.0)+","+std::to_string(b/4.0)+",40)",k);} }
    TEST_METHOD(RasterRowMajor) { VM vm;vm.run(compileToCommands("a[6]; y=0;while(y<2){x=0;while(x<3){a[y*3+x]=y*10+x;x=x+1;}y=y+1;}emit_frame(3,2,a);"));Assert::IsTrue(vm.rasterFrame.has_value());Assert::IsTrue(vm.rasterFrame->values==std::vector<std::uint16_t>({0,1,2,10,11,12})); }
};
}
