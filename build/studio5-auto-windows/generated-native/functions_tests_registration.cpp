#include "tests/cpp/functions_tests.cpp"
#include "registry.hpp"
namespace {
const bool registered = []() {
    pmtests::add("AdvancedFunctions.RecursiveFibonacci", "functions", "tests/cpp/functions_tests.cpp", [](){ ParserTests::AdvancedFunctions instance; instance.RecursiveFibonacci(); }, false);
    pmtests::add("AdvancedFunctions.ArrayPassByReference", "functions", "tests/cpp/functions_tests.cpp", [](){ ParserTests::AdvancedFunctions instance; instance.ArrayPassByReference(); }, false);
    pmtests::add("AdvancedFunctions.FunctionModifiesGlobal", "functions", "tests/cpp/functions_tests.cpp", [](){ ParserTests::AdvancedFunctions instance; instance.FunctionModifiesGlobal(); }, false);
    pmtests::add("AdvancedFunctions.FunctionReturnsArray", "functions", "tests/cpp/functions_tests.cpp", [](){ ParserTests::AdvancedFunctions instance; instance.FunctionReturnsArray(); }, false);
    pmtests::add("AdvancedFunctions.DefaultReturnValue", "functions", "tests/cpp/functions_tests.cpp", [](){ ParserTests::AdvancedFunctions instance; instance.DefaultReturnValue(); }, false);
    return true;
}();
}
