#include "tests/cpp/control_flow_tests.cpp"
#include "registry.hpp"
namespace {
const bool registered = []() {
    pmtests::add("IfBasic.TrueBlock", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfBasic instance; instance.TrueBlock(); }, false);
    pmtests::add("IfBasic.FalseBlock", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfBasic instance; instance.FalseBlock(); }, false);
    pmtests::add("IfBasic.EmptyTrue", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfBasic instance; instance.EmptyTrue(); }, false);
    pmtests::add("IfBasic.EmptyFalse", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfBasic instance; instance.EmptyFalse(); }, false);
    pmtests::add("IfBasic.VarCondition", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfBasic instance; instance.VarCondition(); }, false);
    pmtests::add("IfBasic.VarCondition0", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfBasic instance; instance.VarCondition0(); }, false);
    pmtests::add("IfBasic.ComplexCondition", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfBasic instance; instance.ComplexCondition(); }, false);
    pmtests::add("IfBasic.AndCondition", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfBasic instance; instance.AndCondition(); }, false);
    pmtests::add("IfBasic.AndCondition2", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfBasic instance; instance.AndCondition2(); }, false);
    pmtests::add("IfElse.TrueBranch", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfElse instance; instance.TrueBranch(); }, false);
    pmtests::add("IfElse.FalseBranch", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfElse instance; instance.FalseBranch(); }, false);
    pmtests::add("IfElse.ElseNotTaken_True", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfElse instance; instance.ElseNotTaken_True(); }, false);
    pmtests::add("IfElse.ElseNotTaken_False", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfElse instance; instance.ElseNotTaken_False(); }, false);
    pmtests::add("IfNested.IfInIf_TrueTrue", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfNested instance; instance.IfInIf_TrueTrue(); }, false);
    pmtests::add("IfNested.IfInIf_TrueFalse", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfNested instance; instance.IfInIf_TrueFalse(); }, false);
    pmtests::add("IfNested.IfInIf_FalseTrue", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfNested instance; instance.IfInIf_FalseTrue(); }, false);
    pmtests::add("IfNested.ElseIf_First", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfNested instance; instance.ElseIf_First(); }, false);
    pmtests::add("IfNested.ElseIf_Second", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfNested instance; instance.ElseIf_Second(); }, false);
    pmtests::add("IfNested.TripleNested", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::IfNested instance; instance.TripleNested(); }, false);
    pmtests::add("WhileBasic.ZeroIterations", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileBasic instance; instance.ZeroIterations(); }, false);
    pmtests::add("WhileBasic.SingleIteration", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileBasic instance; instance.SingleIteration(); }, false);
    pmtests::add("WhileBasic.CountUp", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileBasic instance; instance.CountUp(); }, false);
    pmtests::add("WhileBasic.CountDown", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileBasic instance; instance.CountDown(); }, false);
    pmtests::add("WhileBasic.Sum", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileBasic instance; instance.Sum(); }, false);
    pmtests::add("WhileBasic.Product", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileBasic instance; instance.Product(); }, false);
    pmtests::add("WhileConditions.WithAnd", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileConditions instance; instance.WithAnd(); }, false);
    pmtests::add("WhileConditions.WithComparisonInBody", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileConditions instance; instance.WithComparisonInBody(); }, false);
    pmtests::add("WhileConditions.Factorial", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileConditions instance; instance.Factorial(); }, false);
    pmtests::add("WhileConditions.CountEven", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileConditions instance; instance.CountEven(); }, false);
    pmtests::add("WhileNested.TwoLoops", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileNested instance; instance.TwoLoops(); }, false);
    pmtests::add("WhileNested.Triangle", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileNested instance; instance.Triangle(); }, false);
    pmtests::add("WhileWithIf.SumOdd", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileWithIf instance; instance.SumOdd(); }, false);
    pmtests::add("WhileWithIf.SumEven", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileWithIf instance; instance.SumEven(); }, false);
    pmtests::add("WhileWithIf.FirstGreater", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileWithIf instance; instance.FirstGreater(); }, false);
    pmtests::add("WhileWithIf.IfElseInsideWhile", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::WhileWithIf instance; instance.IfElseInsideWhile(); }, false);
    pmtests::add("Programs.Fibonacci10", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Programs instance; instance.Fibonacci10(); }, false);
    pmtests::add("Programs.Gcd", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Programs instance; instance.Gcd(); }, false);
    pmtests::add("Programs.PowerOfTwo", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Programs instance; instance.PowerOfTwo(); }, false);
    pmtests::add("Programs.CollatzSteps", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Programs instance; instance.CollatzSteps(); }, false);
    pmtests::add("Programs.MaxInSequence", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Programs instance; instance.MaxInSequence(); }, false);
    pmtests::add("Comments.SingleLineAtStart", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Comments instance; instance.SingleLineAtStart(); }, false);
    pmtests::add("Comments.SingleLineAtEnd", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Comments instance; instance.SingleLineAtEnd(); }, false);
    pmtests::add("Comments.SingleLineInsideExpression", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Comments instance; instance.SingleLineInsideExpression(); }, false);
    pmtests::add("Comments.MultiLineSimple", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Comments instance; instance.MultiLineSimple(); }, false);
    pmtests::add("Comments.MultiLineInsideExpression", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Comments instance; instance.MultiLineInsideExpression(); }, false);
    pmtests::add("Comments.MultiLineMultiline", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Comments instance; instance.MultiLineMultiline(); }, false);
    pmtests::add("Comments.MixedComments", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Comments instance; instance.MixedComments(); }, false);
    pmtests::add("Comments.DivisionNotComment", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Comments instance; instance.DivisionNotComment(); }, false);
    pmtests::add("Comments.UnclosedMultiLineComment_Throws", "control_flow", "tests/cpp/control_flow_tests.cpp", [](){ ParserTests::Comments instance; instance.UnclosedMultiLineComment_Throws(); }, false);
    return true;
}();
}
