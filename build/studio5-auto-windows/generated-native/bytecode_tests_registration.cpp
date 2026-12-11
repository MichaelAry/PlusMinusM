#include "tests/cpp/bytecode_tests.cpp"
#include "registry.hpp"
namespace {
const bool registered = []() {
    pmtests::add("CodeGenOps.Add", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenOps instance; instance.Add(); }, false);
    pmtests::add("CodeGenOps.Sub", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenOps instance; instance.Sub(); }, false);
    pmtests::add("CodeGenOps.Mul", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenOps instance; instance.Mul(); }, false);
    pmtests::add("CodeGenOps.Div", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenOps instance; instance.Div(); }, false);
    pmtests::add("CodeGenOps.Mod", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenOps instance; instance.Mod(); }, false);
    pmtests::add("CodeGenOps.Pow", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenOps instance; instance.Pow(); }, false);
    pmtests::add("CodeGenOps.Less", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenOps instance; instance.Less(); }, false);
    pmtests::add("CodeGenOps.Greater", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenOps instance; instance.Greater(); }, false);
    pmtests::add("CodeGenOps.And", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenOps instance; instance.And(); }, false);
    pmtests::add("CodeGenControlFlow.IfEmitsJz", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenControlFlow instance; instance.IfEmitsJz(); }, false);
    pmtests::add("CodeGenControlFlow.IfNoElse_HasNoJmp", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenControlFlow instance; instance.IfNoElse_HasNoJmp(); }, false);
    pmtests::add("CodeGenControlFlow.IfElse_HasJzAndJmp", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenControlFlow instance; instance.IfElse_HasJzAndJmp(); }, false);
    pmtests::add("CodeGenControlFlow.While_HasJzAndJmp", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenControlFlow instance; instance.While_HasJzAndJmp(); }, false);
    pmtests::add("CodeGenControlFlow.While_JmpTargetsStart", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenControlFlow instance; instance.While_JmpTargetsStart(); }, false);
    pmtests::add("CodeGenControlFlow.AssignmentEmitsStore", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenControlFlow instance; instance.AssignmentEmitsStore(); }, false);
    pmtests::add("CodeGenControlFlow.HaltIsLast", "bytecode", "tests/cpp/bytecode_tests.cpp", [](){ ParserTests::CodeGenControlFlow instance; instance.HaltIsLast(); }, false);
    return true;
}();
}
