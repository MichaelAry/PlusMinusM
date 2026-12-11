#include "tests/cpp/builtins_tests.cpp"
#include "registry.hpp"
namespace {
const bool registered = []() {
    pmtests::add("MathFunctions.SinZero", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.SinZero(); }, false);
    pmtests::add("MathFunctions.SinPiHalf", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.SinPiHalf(); }, false);
    pmtests::add("MathFunctions.SinPi", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.SinPi(); }, false);
    pmtests::add("MathFunctions.SinWithExpression", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.SinWithExpression(); }, false);
    pmtests::add("MathFunctions.SinWithVariable", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.SinWithVariable(); }, false);
    pmtests::add("MathFunctions.CosZero", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.CosZero(); }, false);
    pmtests::add("MathFunctions.CosPiHalf", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.CosPiHalf(); }, false);
    pmtests::add("MathFunctions.CosPi", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.CosPi(); }, false);
    pmtests::add("MathFunctions.CosWithExpression", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.CosWithExpression(); }, false);
    pmtests::add("MathFunctions.SinCosCombo", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.SinCosCombo(); }, false);
    pmtests::add("MathFunctions.NestedMath", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.NestedMath(); }, false);
    pmtests::add("MathFunctions.MathInLoop", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.MathInLoop(); }, false);
    pmtests::add("MathFunctions.SinWrongArgCount_Throws", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.SinWrongArgCount_Throws(); }, false);
    pmtests::add("MathFunctions.SinOnArray_Throws", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MathFunctions instance; instance.SinOnArray_Throws(); }, false);
    pmtests::add("PrintFunctionMultiArgs.PrintTwoNumbers", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PrintFunctionMultiArgs instance; instance.PrintTwoNumbers(); }, false);
    pmtests::add("PrintFunctionMultiArgs.PrintThreeNumbers", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PrintFunctionMultiArgs instance; instance.PrintThreeNumbers(); }, false);
    pmtests::add("PrintFunctionMultiArgs.PrintMixedTypes", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PrintFunctionMultiArgs instance; instance.PrintMixedTypes(); }, false);
    pmtests::add("PrintFunctionMultiArgs.PrintExpressions", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PrintFunctionMultiArgs instance; instance.PrintExpressions(); }, false);
    pmtests::add("PrintFunctionMultiArgs.PrintNoArgs", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PrintFunctionMultiArgs instance; instance.PrintNoArgs(); }, false);
    pmtests::add("PowFunction.PowBasic", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PowFunction instance; instance.PowBasic(); }, false);
    pmtests::add("PowFunction.PowZeroAndOne", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PowFunction instance; instance.PowZeroAndOne(); }, false);
    pmtests::add("PowFunction.PowNegativeExp", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PowFunction instance; instance.PowNegativeExp(); }, false);
    pmtests::add("PowFunction.PowWithExpressions", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PowFunction instance; instance.PowWithExpressions(); }, false);
    pmtests::add("PowFunction.PowWithVariables", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PowFunction instance; instance.PowWithVariables(); }, false);
    pmtests::add("PowFunction.PowWithArrays", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PowFunction instance; instance.PowWithArrays(); }, false);
    pmtests::add("PowFunction.PowNestedMath", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PowFunction instance; instance.PowNestedMath(); }, false);
    pmtests::add("PowFunction.PowInsideArrayIndex", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PowFunction instance; instance.PowInsideArrayIndex(); }, false);
    pmtests::add("PowFunction.PowCombinedWithOtherFunctions", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PowFunction instance; instance.PowCombinedWithOtherFunctions(); }, false);
    pmtests::add("PowFunction.PowWrongArgCount_Throws", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::PowFunction instance; instance.PowWrongArgCount_Throws(); }, false);
    pmtests::add("Factorial.BasicFactorialOperator", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::Factorial instance; instance.BasicFactorialOperator(); }, false);
    pmtests::add("Factorial.BasicFactorialFunction", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::Factorial instance; instance.BasicFactorialFunction(); }, false);
    pmtests::add("Factorial.FactorialPrecedence", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::Factorial instance; instance.FactorialPrecedence(); }, false);
    pmtests::add("Factorial.FactorialWithUnaryMinus", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::Factorial instance; instance.FactorialWithUnaryMinus(); }, false);
    pmtests::add("Factorial.FactorialInExpressions", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::Factorial instance; instance.FactorialInExpressions(); }, false);
    pmtests::add("Factorial.FactorialWithArrays", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::Factorial instance; instance.FactorialWithArrays(); }, false);
    pmtests::add("Factorial.FactorialWrongInput_Throws", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::Factorial instance; instance.FactorialWrongInput_Throws(); }, false);
    pmtests::add("MultiFactorial.DoubleFactorial", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MultiFactorial instance; instance.DoubleFactorial(); }, false);
    pmtests::add("MultiFactorial.TripleFactorial", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MultiFactorial instance; instance.TripleFactorial(); }, false);
    pmtests::add("MultiFactorial.DoubleFactorialWithSpaces", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MultiFactorial instance; instance.DoubleFactorialWithSpaces(); }, false);
    pmtests::add("MultiFactorial.RepeatedFactorialInBrackets", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MultiFactorial instance; instance.RepeatedFactorialInBrackets(); }, false);
    pmtests::add("MultiFactorial.MultiFactorialInExpression", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MultiFactorial instance; instance.MultiFactorialInExpression(); }, false);
    pmtests::add("MultiFactorial.MultiFactorialWithArray", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MultiFactorial instance; instance.MultiFactorialWithArray(); }, false);
    pmtests::add("MultiFactorial.SinTeilor", "builtins", "tests/cpp/builtins_tests.cpp", [](){ ParserTests::MultiFactorial instance; instance.SinTeilor(); }, false);
    return true;
}();
}
