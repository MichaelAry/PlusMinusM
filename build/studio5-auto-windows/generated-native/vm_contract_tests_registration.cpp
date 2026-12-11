#include "tests/cpp/vm_contract_tests.cpp"
#include "registry.hpp"
namespace {
const bool registered = []() {
    pmtests::add("VmContract.RootJoinsChildren", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.RootJoinsChildren(); }, false);
    pmtests::add("VmContract.NestedChildren", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.NestedChildren(); }, false);
    pmtests::add("VmContract.UnknownGo", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.UnknownGo(); }, false);
    pmtests::add("VmContract.DoubleLock", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.DoubleLock(); }, false);
    pmtests::add("VmContract.UnlockWithoutLock", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.UnlockWithoutLock(); }, false);
    pmtests::add("VmContract.ChildErrorPropagation", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.ChildErrorPropagation(); }, false);
    pmtests::add("VmContract.SyncWhileLocked", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.SyncWhileLocked(); }, false);
    pmtests::add("VmContract.AutomaticJoin", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.AutomaticJoin(); }, false);
    pmtests::add("VmContract.ReuseAfterSuccess", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.ReuseAfterSuccess(); }, false);
    pmtests::add("VmContract.ReuseAfterFailure", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.ReuseAfterFailure(); }, false);
    pmtests::add("VmContract.TraceBound", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.TraceBound(); }, false);
    pmtests::add("VmContract.TraceReset", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.TraceReset(); }, false);
    pmtests::add("VmContract.ProfileCounts", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.ProfileCounts(); }, false);
    pmtests::add("VmContract.InvalidJump", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.InvalidJump(); }, false);
    pmtests::add("VmContract.InvalidConditionalJump", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.InvalidConditionalJump(); }, false);
    pmtests::add("VmContract.InvalidFunctionEntry", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.InvalidFunctionEntry(); }, false);
    pmtests::add("VmContract.NegativeCallArity", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.NegativeCallArity(); }, false);
    pmtests::add("VmContract.NegativeArrayLiteral", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.NegativeArrayLiteral(); }, false);
    pmtests::add("VmContract.InvalidOpcode", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.InvalidOpcode(); }, false);
    pmtests::add("VmContract.CompileCoordinates", "vm_contract", "tests/cpp/vm_contract_tests.cpp", [](){ ParserTests::VmContract instance; instance.CompileCoordinates(); }, false);
    return true;
}();
}
