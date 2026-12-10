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
TEST_CLASS(LanguageContract) {
public:
    TEST_METHOD(UnaryBeforePower) { near("-2^2", -4); }
    TEST_METHOD(NegativeExponent) { near("2^-3", 0.125); }
    TEST_METHOD(NestedPower) { near("2^3^2", 512); }
    TEST_METHOD(NegativeRemainder) { near("-7%3", -1); }
    TEST_METHOD(FractionalLiteral) { near("0.125+0.25", 0.375); }
    TEST_METHOD(CommentBetweenTokens) { near("2/* comment */+3", 5); }
    TEST_METHOD(LineComment) { near("// hi\n2+3", 5); }
    TEST_METHOD(UnknownVariable) { near("absent", 0); }
    TEST_METHOD(UnknownNumericCall) { near("absent(7)", 0); }
    TEST_METHOD(CaseSensitive) { near("x=4; X=9; x-X", -5); }
    TEST_METHOD(TypePrefix) { near("int x=1.5; x", 1.5); }
    TEST_METHOD(MultipleAssignment) { near("x=2,y=3; x*y", 6); }
    TEST_METHOD(EagerAnd) { near("x=0; func f(){x=x+1;return 1;} 0&&f(); x", 1); }
    TEST_METHOD(EmptyArrayTruthy) { near("a=[]; x=0; if(a){x=1;} x", 1); }
    TEST_METHOD(EmptyStringFalse) { near("x=1; if(\"\"){x=0;} x", 1); }
    TEST_METHOD(ComplexTruthy) { near("x=0; if(complex(0,1)){x=1;} x", 1); }
    TEST_METHOD(DynamicScope) { near("func outer(x){return inner();} func inner(){return x;} outer(7)", 7); }
    TEST_METHOD(DynamicAssignment) { near("func outer(x){inner(); return x;} func inner(){x=x+2;} outer(5)", 7); }
    TEST_METHOD(ParameterShadow) { near("x=8; func f(x){x=x+2;return x;} f(3); x", 8); }
    TEST_METHOD(MissingArgument) { near("func f(a,b){return a+b;} f(4)", 4); }
    TEST_METHOD(ExtraArgument) { near("func f(a){return a;} f(4,9)", 4); }
    TEST_METHOD(ForwardCall) { near("x=f(3); func f(a){return a*2;} x", 6); }
    TEST_METHOD(MutualRecursion) { near("func even(n){if(n<1){return 1;} return odd(n-1);} func odd(n){if(n<1){return 0;} return even(n-1);} even(12)", 1); }
    TEST_METHOD(ImplicitReturn) { near("proc f(){x=2;} f()", 0); }
    TEST_METHOD(BareReturn) { near("func f(){return;} f()", 0); }
    TEST_METHOD(LastDefinitionWins) { near("func f(){return 1;} func f(){return 2;} f()", 2); }
    TEST_METHOD(BuiltinPrecedence) { near("func abs(x){return 9;} abs(-2)", 2); }
    TEST_METHOD(FractionalIndex) { near("a=[4,8]; a[1.9]", 8); }
    TEST_METHOD(FractionalSize) { near("a[2.9]; len(a)", 2); }
    TEST_METHOD(ResizeAlias) { near("a=[2]; b=a; resize(b,3); len(a)+a[2]", 3); }
    TEST_METHOD(ArrayArgumentAlias) { near("a=[3]; func setfirst(b){b[0]=9;} setfirst(a); a[0]", 9); }
    TEST_METHOD(ReturnArrayAlias) { near("a=[4]; func f(b){return b;} c=f(a); c[0]=8; a[0]", 8); }
    TEST_METHOD(ScalarCopy) { near("a=3; b=a; b=8; a", 3); }
    TEST_METHOD(ResizeTruncation) { near("a=[4,9]; resize(a,1); resize(a,2); a[1]", 0); }
    TEST_METHOD(ZeroLength) { near("a[0]; len(a)", 0); }
    TEST_METHOD(BlockNotScope) { near("if(1){x=3;} x", 3); }
    TEST_METHOD(NegativeIndex) { runtimeReject("a=[1]; a[-1]"); }
    TEST_METHOD(IndexAtLength) { runtimeReject("a=[1]; a[1]"); }
    TEST_METHOD(IndexNaN) { runtimeReject("a=[1]; a[0/0]"); }
    TEST_METHOD(IndexInf) { runtimeReject("a=[1]; a[1/0]"); }
    TEST_METHOD(StoreOutsideArray) { runtimeReject("a=[1]; a[1]=2;"); }
    TEST_METHOD(NegativeSize) { runtimeReject("a[-1];"); }
    TEST_METHOD(InfiniteSize) { runtimeReject("a[1/0];"); }
    TEST_METHOD(InvalidResize) { runtimeReject("a=[1]; resize(a,-1);"); }
    TEST_METHOD(LenWrongType) { runtimeReject("len(1)"); }
    TEST_METHOD(LenWrongArity) { runtimeReject("len()"); }
    TEST_METHOD(StringArithmetic) { runtimeReject("\"a\"+2"); }
    TEST_METHOD(ComplexOrdering) { runtimeReject("complex(1,2)>1"); }
    TEST_METHOD(ComplexModulo) { runtimeReject("complex(1,2)%2"); }
    TEST_METHOD(MissingParenthesis) { compileReject("print(1;"); }
    TEST_METHOD(MissingOperand) { compileReject("x=2+;"); }
    TEST_METHOD(UnclosedBlock) { compileReject("if(1){x=2;"); }
    TEST_METHOD(InvalidCharacter) { compileReject("@"); }
    TEST_METHOD(MissingFunctionParen) { compileReject("func f( {return 1;}"); }
    TEST_METHOD(PrintZeroAndEmpty) { Assert::AreEqual(std::string("\n0\n"), getOutput("print();print(0);")); }
    TEST_METHOD(PrintArray) { Assert::AreEqual(std::string("[1, 2, 3]\n"), getOutput("a=[1,2,3]; print(a);")); }
    TEST_METHOD(PrintString) { Assert::AreEqual(std::string("hello 2\n"), getOutput("print(\"hello\",2);")); }
    TEST_METHOD(StringReturn) { Assert::AreEqual(std::string("hello\n"), getOutput("func f(){return \"hello\";} print(f());")); }
};
}
