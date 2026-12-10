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
TEST_CLASS(MathContract) {
public:
    TEST_METHOD(Complex) { near("im(complex(3,4))", 4); }
    TEST_METHOD(Cplx) { near("im(cplx(3,4))", 4); }
    TEST_METHOD(Real) { near("real(cplx(3,4))", 3); }
    TEST_METHOD(Imag) { near("imag(cplx(3,4))", 4); }
    TEST_METHOD(Re) { near("re(complex(3,4))", 3); }
    TEST_METHOD(ImReal) { near("im(3)", 0); }
    TEST_METHOD(Conjugate) { near("im(conj(complex(3,4)))", -4); }
    TEST_METHOD(Argument) { near("arg(complex(0,1))", std::acos(-1.0)/2); }
    TEST_METHOD(Abs) { near("abs(-4)", 4); }
    TEST_METHOD(Cabs) { near("cabs(complex(3,4))", 5); }
    TEST_METHOD(Cadd) { near("im(cadd(complex(1,2),complex(3,4)))", 6); }
    TEST_METHOD(Csub) { near("re(csub(complex(1,2),complex(3,4)))", -2); }
    TEST_METHOD(Cmul) { near("im(cmul(complex(1,2),complex(3,4)))", 10); }
    TEST_METHOD(Cdiv) { near("re(cdiv(complex(2,4),2))", 1); }
    TEST_METHOD(Sin) { near("sin(pi()/2)", 1); }
    TEST_METHOD(Cos) { near("cos(pi())", -1); }
    TEST_METHOD(Tan) { near("tan(pi()/4)", 1); }
    TEST_METHOD(Asin) { near("asin(1)", std::acos(-1.0)/2); }
    TEST_METHOD(Acos) { near("acos(-1)", std::acos(-1.0)); }
    TEST_METHOD(Atan) { near("atan(1)", std::acos(-1.0)/4); }
    TEST_METHOD(Atan2) { near("atan2(1,0)", std::acos(-1.0)/2); }
    TEST_METHOD(Sqrt) { near("sqrt(81)", 9); }
    TEST_METHOD(ComplexSqrt) { near("im(sqrt(-9))", 3); }
    TEST_METHOD(Cbrt) { near("cbrt(-27)", -3); }
    TEST_METHOD(Exp) { near("exp(1)", std::exp(1.0)); }
    TEST_METHOD(Log) { near("log(e())", 1); }
    TEST_METHOD(Log10) { near("log10(1000)", 3); }
    TEST_METHOD(ComplexLog) { near("im(log(-1))", std::acos(-1.0)); }
    TEST_METHOD(Floor) { near("floor(-1.1)", -2); }
    TEST_METHOD(Ceil) { near("ceil(-1.1)", -1); }
    TEST_METHOD(Round) { near("round(-2.5)", -3); }
    TEST_METHOD(SignNegative) { near("sign(-2)", -1); }
    TEST_METHOD(SignZero) { near("sign(0)", 0); }
    TEST_METHOD(Min) { near("min(-3,4)", -3); }
    TEST_METHOD(Max) { near("max(-3,4)", 4); }
    TEST_METHOD(Hypot) { near("hypot(5,12)", 13); }
    TEST_METHOD(ClampLow) { near("clamp(-1,0,2)", 0); }
    TEST_METHOD(ClampHigh) { near("clamp(3,0,2)", 2); }
    TEST_METHOD(LerpExtrapolate) { near("lerp(2,4,2)", 6); }
    TEST_METHOD(Deg) { near("deg(pi())", 180); }
    TEST_METHOD(Rad) { near("rad(180)", std::acos(-1.0)); }
    TEST_METHOD(Pow) { near("pow(2,10)", 1024); }
    TEST_METHOD(ComplexPow) { near("im(pow(-1,0.5))", 1); }
    TEST_METHOD(FactZero) { near("fact(0)", 1); }
    TEST_METHOD(Multifact) { near("multifact(8,3)", 80); }
    TEST_METHOD(Pi) { near("pi()", std::acos(-1.0)); }
    TEST_METHOD(E) { near("e()", std::exp(1.0)); }
    TEST_METHOD(PostfixFact) { near("5!", 120); }
    TEST_METHOD(PostfixMultifact) { near("7!!", 105); }
    TEST_METHOD(MathArity) { runtimeReject("sin()"); }
    TEST_METHOD(ConstantArity) { runtimeReject("pi(1)"); }
    TEST_METHOD(MathString) { runtimeReject("sqrt(\"x\")"); }
    TEST_METHOD(RealOnlyComplex) { runtimeReject("floor(complex(1,2))"); }
    TEST_METHOD(NegativeFact) { runtimeReject("fact(-1)"); }
    TEST_METHOD(FractionalFact) { runtimeReject("fact(1.5)"); }
    TEST_METHOD(InvalidMultifactStep) { runtimeReject("multifact(5,0)"); }
    TEST_METHOD(DivisionInfinity) { Assert::IsTrue(std::isinf(evaluate("1/0"))); }
    TEST_METHOD(ZeroDivisionNaN) { Assert::IsTrue(std::isnan(evaluate("0/0"))); }
    TEST_METHOD(LogZero) { Assert::IsTrue(std::isinf(evaluate("log(0)"))); }
    TEST_METHOD(FactorialOverflow) { Assert::IsTrue(std::isinf(evaluate("fact(171)"))); }
    TEST_METHOD(AsinDomain) { Assert::IsTrue(std::isnan(evaluate("asin(2)"))); }
    TEST_METHOD(TrigIdentityGrid) { for(int i=-32;i<=32;++i){const auto x=std::to_string(i/8.0); near("sin("+x+")^2+cos("+x+")^2",1);} }
    TEST_METHOD(ComplexNormGrid) { for(int a=-3;a<=3;++a)for(int b=-3;b<=3;++b){auto s="complex("+std::to_string(a)+","+std::to_string(b)+")";near("abs("+s+")",std::hypot(a,b));} }
};
}
