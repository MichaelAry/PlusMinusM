#include "tests/cpp/scientific_contract_tests.cpp"
#include "registry.hpp"
namespace {
const bool registered = []() {
    pmtests::add("ScientificContract.Origin", "scientific_contract", "tests/cpp/scientific_contract_tests.cpp", [](){ ParserTests::ScientificContract instance; instance.Origin(); }, false);
    pmtests::add("ScientificContract.PeriodTwo", "scientific_contract", "tests/cpp/scientific_contract_tests.cpp", [](){ ParserTests::ScientificContract instance; instance.PeriodTwo(); }, false);
    pmtests::add("ScientificContract.Exterior", "scientific_contract", "tests/cpp/scientific_contract_tests.cpp", [](){ ParserTests::ScientificContract instance; instance.Exterior(); }, false);
    pmtests::add("ScientificContract.ImaginaryExterior", "scientific_contract", "tests/cpp/scientific_contract_tests.cpp", [](){ ParserTests::ScientificContract instance; instance.ImaginaryExterior(); }, false);
    pmtests::add("ScientificContract.BoundaryAtTwo", "scientific_contract", "tests/cpp/scientific_contract_tests.cpp", [](){ ParserTests::ScientificContract instance; instance.BoundaryAtTwo(); }, false);
    pmtests::add("ScientificContract.ZeroIterationBudget", "scientific_contract", "tests/cpp/scientific_contract_tests.cpp", [](){ ParserTests::ScientificContract instance; instance.ZeroIterationBudget(); }, false);
    pmtests::add("ScientificContract.ConjugateSymmetry", "scientific_contract", "tests/cpp/scientific_contract_tests.cpp", [](){ ParserTests::ScientificContract instance; instance.ConjugateSymmetry(); }, false);
    pmtests::add("ScientificContract.IndependentComplexOracle", "scientific_contract", "tests/cpp/scientific_contract_tests.cpp", [](){ ParserTests::ScientificContract instance; instance.IndependentComplexOracle(); }, false);
    pmtests::add("ScientificContract.RasterRowMajor", "scientific_contract", "tests/cpp/scientific_contract_tests.cpp", [](){ ParserTests::ScientificContract instance; instance.RasterRowMajor(); }, false);
    return true;
}();
}
