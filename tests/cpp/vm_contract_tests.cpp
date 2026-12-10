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
TEST_CLASS(VmContract) {
public:
    TEST_METHOD(RootJoinsChildren) { near("x=0; proc f(){lock(x);x=x+1;unlock(x);} go f(); go f(); sync; x", 2); }
    TEST_METHOD(NestedChildren) { near("x=0; proc leaf(){lock(x);x=x+1;unlock(x);} proc parent(){go leaf();sync;} go parent();go parent();sync;x", 2); }
    TEST_METHOD(UnknownGo) { near("go missing(1);sync; 3", 3); }
    TEST_METHOD(DoubleLock) { runtimeReject("lock(x);lock(x);"); }
    TEST_METHOD(UnlockWithoutLock) { runtimeReject("unlock(x);"); }
    TEST_METHOD(ChildErrorPropagation) { runtimeReject("proc f(){a=[1];print(a[2]);} go f();sync;"); }
    TEST_METHOD(SyncWhileLocked) { runtimeReject("proc f(){return;} lock(x);go f();sync;unlock(x);"); }
    TEST_METHOD(AutomaticJoin) { auto vars=runAndGetVars("x=0; proc f(){lock(x);x=x+1;unlock(x);} go f();go f();");Assert::AreEqual(2.0,vars.at("x")); }
    TEST_METHOD(ReuseAfterSuccess) { VM vm;vm.run(compileToCommands("x=4;print(x);"));Assert::AreEqual(7.0,vm.run(compileToCommands("7")));Assert::IsTrue(vm.vars.empty());Assert::IsTrue(vm.output.empty()); }
    TEST_METHOD(ReuseAfterFailure) { VM vm;reject([&]{vm.run(compileToCommands("a=[1];print(a[3]);"));});Assert::AreEqual(4.0,vm.run(compileToCommands("2+2"))); }
    TEST_METHOD(TraceBound) { VM vm;vm.traceEnabled=true;vm.run(compileToCommands("i=0;while(i<1000){i=i+1;}"));Assert::AreEqual(VM::TraceLimit,vm.traceEvents.size());Assert::IsTrue(vm.traceSeen.load()>VM::TraceLimit); }
    TEST_METHOD(TraceReset) { VM vm;vm.traceEnabled=true;vm.run(compileToCommands("i=0;while(i<30){i=i+1;}"));auto first=vm.traceSeen.load();vm.run(compileToCommands("1"));Assert::IsTrue(vm.traceSeen.load()<first); }
    TEST_METHOD(ProfileCounts) { VM vm;vm.profileEnabled=true;vm.run(compileToCommands("2+3"));Assert::AreEqual(std::uint64_t(1),vm.opcodeCounts[static_cast<std::size_t>(OpCode::Add)].load());vm.run(compileToCommands("2*3"));Assert::AreEqual(std::uint64_t(0),vm.opcodeCounts[static_cast<std::size_t>(OpCode::Add)].load()); }
    TEST_METHOD(InvalidJump) { VM vm;Command c{OpCode::Jmp};c.target=-1;reject([&]{vm.run({c});}); }
    TEST_METHOD(InvalidConditionalJump) { VM vm;Command c{OpCode::Jz};c.target=999;reject([&]{vm.run({c});}); }
    TEST_METHOD(InvalidFunctionEntry) { VM vm;Command c{OpCode::FuncDef};c.target=-1;reject([&]{vm.run({c});}); }
    TEST_METHOD(NegativeCallArity) { VM vm;Command c{OpCode::Call};c.argc=-1;reject([&]{vm.run({c});}); }
    TEST_METHOD(NegativeArrayLiteral) { VM vm;Command c{OpCode::MakeArray};c.argc=-1;reject([&]{vm.run({c});}); }
    TEST_METHOD(InvalidOpcode) { VM vm;Command c{static_cast<OpCode>(999)};reject([&]{vm.run({c});}); }
    TEST_METHOD(CompileCoordinates) { try{compileToCommands("x=1;\nprint(;");}catch(const CompileError& e){Assert::AreEqual(std::size_t(2),e.line);Assert::IsTrue(e.column>0);return;}Assert::Fail(); }
};
}
