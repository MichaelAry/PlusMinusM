#include "tests/cpp/arrays_tests.cpp"
#include "registry.hpp"
namespace {
const bool registered = []() {
    pmtests::add("ArraysInit.ArrayWithSize", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysInit instance; instance.ArrayWithSize(); }, false);
    pmtests::add("ArraysInit.ArrayWithValues", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysInit instance; instance.ArrayWithValues(); }, false);
    pmtests::add("ArraysInit.SingleElementArray", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysInit instance; instance.SingleElementArray(); }, false);
    pmtests::add("ArraysInit.ResizeArray", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysInit instance; instance.ResizeArray(); }, false);
    pmtests::add("ArraysAccess.ReadElement", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysAccess instance; instance.ReadElement(); }, false);
    pmtests::add("ArraysAccess.WriteElement", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysAccess instance; instance.WriteElement(); }, false);
    pmtests::add("ArraysAccess.WriteWithExpressionIndex", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysAccess instance; instance.WriteWithExpressionIndex(); }, false);
    pmtests::add("ArraysAccess.ReadOutOfBounds_Throws", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysAccess instance; instance.ReadOutOfBounds_Throws(); }, false);
    pmtests::add("ComplexArrays.WhiteboardExample", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ComplexArrays instance; instance.WhiteboardExample(); }, false);
    pmtests::add("ComplexArrays.ArrayInLoop", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ComplexArrays instance; instance.ArrayInLoop(); }, false);
    pmtests::add("ArraysLen.LenOnInitializedArray", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysLen instance; instance.LenOnInitializedArray(); }, false);
    pmtests::add("ArraysLen.LenOnSizedArray", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysLen instance; instance.LenOnSizedArray(); }, false);
    pmtests::add("ArraysLen.LenAfterResize", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysLen instance; instance.LenAfterResize(); }, false);
    pmtests::add("ArraysLen.LenInExpression", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysLen instance; instance.LenInExpression(); }, false);
    pmtests::add("ArraysLen.LenInWhileCondition", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysLen instance; instance.LenInWhileCondition(); }, false);
    pmtests::add("ArraysLen.LenOnPassedArray", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysLen instance; instance.LenOnPassedArray(); }, false);
    pmtests::add("ArraysLen.LenOnNonArray_Throws", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArraysLen instance; instance.LenOnNonArray_Throws(); }, false);
    pmtests::add("ArrayDynamicResize.GrowDoubleSize", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArrayDynamicResize instance; instance.GrowDoubleSize(); }, false);
    pmtests::add("ArrayDynamicResize.GrowByConstant", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArrayDynamicResize instance; instance.GrowByConstant(); }, false);
    pmtests::add("ArrayDynamicResize.GrowLoop", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArrayDynamicResize instance; instance.GrowLoop(); }, false);
    pmtests::add("ArrayDynamicResize.GrowByFormula", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArrayDynamicResize instance; instance.GrowByFormula(); }, false);
    pmtests::add("ArrayDynamicResize.ShrinkHalfSize", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArrayDynamicResize instance; instance.ShrinkHalfSize(); }, false);
    pmtests::add("ArrayDynamicResize.ShrinkByConstant", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArrayDynamicResize instance; instance.ShrinkByConstant(); }, false);
    pmtests::add("ArrayDynamicResize.ShrinkToZero", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArrayDynamicResize instance; instance.ShrinkToZero(); }, false);
    pmtests::add("ArrayDynamicResize.ShrinkLoop", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArrayDynamicResize instance; instance.ShrinkLoop(); }, false);
    pmtests::add("ArrayDynamicResize.GrowThenShrink", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArrayDynamicResize instance; instance.GrowThenShrink(); }, false);
    pmtests::add("ArrayDynamicResize.ShrinkThenGrow", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArrayDynamicResize instance; instance.ShrinkThenGrow(); }, false);
    pmtests::add("ArrayDynamicResize.ChainResize", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArrayDynamicResize instance; instance.ChainResize(); }, false);
    pmtests::add("ArrayDynamicResize.ShrinkOutOfBoundsAccess_Throws", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArrayDynamicResize instance; instance.ShrinkOutOfBoundsAccess_Throws(); }, false);
    pmtests::add("ArrayDynamicResize.NegativeResize_Throws", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::ArrayDynamicResize instance; instance.NegativeResize_Throws(); }, false);
    pmtests::add("DeepNestedArraysAndMath.SimpleNestedArrayIndex", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::DeepNestedArraysAndMath instance; instance.SimpleNestedArrayIndex(); }, false);
    pmtests::add("DeepNestedArraysAndMath.MathFunctionAsIndex", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::DeepNestedArraysAndMath instance; instance.MathFunctionAsIndex(); }, false);
    pmtests::add("DeepNestedArraysAndMath.MathInsideArrayInsideMath", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::DeepNestedArraysAndMath instance; instance.MathInsideArrayInsideMath(); }, false);
    pmtests::add("DeepNestedArraysAndMath.UserExampleExact", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::DeepNestedArraysAndMath instance; instance.UserExampleExact(); }, false);
    pmtests::add("DeepNestedArraysAndMath.ExtremeNesting", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::DeepNestedArraysAndMath instance; instance.ExtremeNesting(); }, false);
    pmtests::add("DeepNestedArraysAndMath.NestedFunctionCalls", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::DeepNestedArraysAndMath instance; instance.NestedFunctionCalls(); }, false);
    pmtests::add("DeepNestedArraysAndMath.ArrayInsideArrayInsideCos", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::DeepNestedArraysAndMath instance; instance.ArrayInsideArrayInsideCos(); }, false);
    pmtests::add("DeepNestedArraysAndMath.DeepNestedMathWrappedInArray", "arrays", "tests/cpp/arrays_tests.cpp", [](){ ParserTests::DeepNestedArraysAndMath instance; instance.DeepNestedMathWrappedInArray(); }, false);
    return true;
}();
}
