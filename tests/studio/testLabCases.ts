// Shared scenario fixtures for Studio 5 Vitest. No runtime dependency on Vitest.
export const manifest = [
  {id:"LanguageContract.A",group:"language_contract",source:"tests/cpp/language_contract_tests.cpp",slow:false},
  {id:"MathContract.B",group:"math_contract",source:"tests/cpp/math_contract_tests.cpp",slow:false},
  {id:"AsyncPerformance.C",group:"concurrency",source:"tests/cpp/concurrency_tests.cpp",slow:true},
];
