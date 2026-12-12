# Проверки, benchmarks и состояние

Документ отделяет реализацию, тестовое покрытие и фактические результаты. Источник статуса — конкретный SHA, CI run/job и дата проверки. Не использовать зелёный статус одного job как доказательство остальных.

## 1. Статусы

IMPLEMENTED — код присутствует, не подтверждает корректность; VERIFIED — конкретный сценарий прошёл на указанной ревизии/платформе; PARTIAL — часть проверок есть или незавершена; FAIL — известная ошибка; NOT RUN — не запускалось/не наблюдалось; PLANNED — реализации нет. Отдельно указывать merged/open: это Git-состояние, а не test status.

## 2. Native coverage

Root CMake с BUILD_TESTING и Python регистрирует 9 CTest целей:
- core_smoke — базовый compiler/VM;
- drawer_smoke — Math, complex and plot;
- raster_transport_smoke — generic wire encoding/validation;
- raster_vm_smoke — VM captures/reset;
- mandelbrot_runner_smoke — реальные PM frame/orbit/tile, strict escape, continuation;
- mandelbrot_advanced_smoke — scientific fields, traps, AA/seams;
- complex_dynamics_smoke — orbit, Julia, bifurcation, Newton vs independent reference;
- mandelbrot_deep_zoom_smoke — limb arithmetic, perturbation/series/BLA, Decimal oracle;
- native_quick — portable adapter quick subset.

225 original TEST_METHOD cases (retained; expanded manifest described below): arithmetic, arrays, builtins, bytecode, concurrency, control_flow, functions. Full suite и individually isolated jobs — не одно и то же, выполнять применимый вариант. [CMakeLists](../../CMakeLists.txt), [tests/cpp](../../tests/cpp/), [portable](../../tests/portable/), [tools](../../tools/).

~~~sh
ctest --test-dir build/native -C Release --output-on-failure
./build/native/plusminus_native_tests --list
./build/native/plusminus_native_tests --suite full
node scripts/verify-native-isolation.mjs --build-dir build/native
node scripts/smoke-native.mjs --build-dir build/native
python scripts/check-qt-native-parity.py --build-dir build/native
~~~

Для Windows Release executable path. Qt adapter parity проверяет соответствие отчётов, не реальный GUI.

## 3. Studio / tooling matrix

| Область | Проверки |
|---|---|
| Qt adapter, history, diagnostics, launcher, internals, plot | python ide/smoke_test.py; python -m unittest discover -s tools -p 'test_*.py' |
| Qt UI | tools/smoke_qt.py, studio_qt.py --self-test/--gui-smoke, native Windows startup |
| Studio 5 TS | npm run test/typecheck/lint:types/build:ui |
| Studio 5 Rust | cargo check --all-targets, cargo test, cargo clippy --all-targets (staged sidecars) |
| Sidecars and packaging | stage-native, native-isolation, smoke-native, npm run tauri build, extracted MSI/deb smoke |
| GUI + migration | cutover checklist Windows/Linux x64; actual installed interaction, data migration, rollback |
| Scientific | Native oracle, wire validation, exact coverage, local recolor, stale jobs, cancel, GUI PNG/CSV |
| Core #32 | Existing 225 tests, four science smoke suites, Qt/TS anchor compatibility, manual probes and paired benchmark |

Do not create/modify automated tests, fixtures, snapshots, mocks or coverage unless explicitly requested (AGENTS.md). Run existing tests. When failures are due to code/contract changes, do not weaken tests to green; fix production code or request authorization for intended contract/test changes.

## 4. Benchmarks and metrics

[Core VM benchmark](../CORE_VM_OPTIMIZATION.md): tools/bench_vm.py baseline/build/plusminus_runner candidate/build/plusminus_runner --repeats 5 --output vm-benchmark.json. 10 workloads, warmup, alternating AB/BA, median/min/max, deterministic output equality, profile separate. Workflow core-performance.yml builds exact PR base and candidate; report records errors and disagreements and may finish green even when individual benchmark cases failed (measurement, not correctness gate). Inspect artifact before claiming speedup.

[High Performance Mandelbrot](../HIGH_PERFORMANCE_MANDELBROT.md): tools/bench_mandelbrot_tiles.py, compare exact escape maps and reference vs optimized flags. Legacy full-frame script tools/bench_mandelbrot_runner.py. Deep Zoom smoke report tools/smoke_mandelbrot_deep_zoom.py runner --report output.json is small correctness-case timings, not GUI performance. Benchmark under identical hardware/OS/compiler flags, view/source hash, iteration budget, workers, cache warm/cold, and repeats. Report output matching, sample distribution, failures and limitations.

Compile time != VM execution (includes preparation) != subprocess wall != UI latency. Aggregate VM time over workers can exceed wall. Opcode count != time. Avoided iterations != wall-time speedup. Qt child CPU/RSS and Rust backend CPU/RSS measure different processes; complete desktop memory requires WebView + backend + children. Do not compare unlike metrics.

## 5. Evidence snapshot — master after #32

Source baseline d7e133c00030c48a2f1beb486077c0f0798451e7; PR #32 head 77150e818718a69373cbcc91a9c7ae640c7d9bf9, merged into master. Evidence below was retrieved from PR workflows during documentation work on 2026-12-11 (local date; CI logs 2026-12-10 UTC). This does not substitute for running on the current head of a later branch.

| Check | Observed | Evidence |
|---|---|---|
| Linux CTest and CLI smoke on #32 head | 9/9 CTest passed, CLI 6 tests OK | [Desktop run / Linux job](https://github.com/MichaelAry/PlusMinusM/actions/runs/48657720119/job/149550158787) |
| Desktop workflow | FAIL: Linux unit/interpreter step, Windows/macOS Python runner and module steps | [Run 48657720119](https://github.com/MichaelAry/PlusMinusM/actions/runs/48657720119) |
| Specific Linux Python regression | tools/test_internals.py::LanguageInternalsTests.test_repository_targets_resolve, 53 tests, one error | Same Linux job, traceback: Cannot locate C++ anchor: if (name == "complex" \|\| name == "cplx") |
| Mandelbrot differential benchmark Linux | completed success | [Studio 5 run 48657720171](https://github.com/MichaelAry/PlusMinusM/actions/runs/48657720171) |
| Studio 5 per-platform full packaging | in progress at observation; Linux Rust check/tests/Clippy succeeded, frontend checks observed on Linux/Windows | Same Studio 5 run; re-query latest status |
| Core performance workflow | completed success; core-vm-benchmark artifact exists | [Run 48657720549](https://github.com/MichaelAry/PlusMinusM/actions/runs/48657720549) |
| Numeric speedups from benchmark | NOT VERIFIED here: artifact contents not inspected | Do not invent a speedup coefficient |
| Installed GUI/manual acceptance | NOT RUN in this documentation task | [cutover checklist](../migration/PRE_CUTOVER_VERIFICATION.md) |

## 6. Known issues and open work

1. **Qt Language Internals stale anchors after #32.** The Math dispatch changed from string conditions to Builtin enum comparisons, while ide/internals.py still has a string anchor. Linux test above fails. Review every source anchor, including Studio 5 language.rs, against current mathlib/executor. Windows/macOS failures are observed at module-test steps; exact causes there not independently inspected. This documentation task does not fix them. Re-run existing tests after production-anchor correction.
2. **Desktop cutover not approved.** Studio 4 remains default, installed Studio 5 acceptance and real SQLite migration/rollback evidence still required. Historical FEATURE_PARITY entries must be read with their baseline.
3. **Core compatibility / robustness.** Dynamic scope, eager &&, permissive missing name/function and fractional index truncation are intentional current behavior. No general bytecode verifier, strict mode, parser/resource/thread quota or deadlock-cycle detection; no thread pool/JIT.
4. **Scientific uncertainty.** Finite orbit tests do not prove membership; finite-time Lyapunov not proof of chaos; Newton local candidates not certified; Deep Zoom estimates not interval certificates. No claimed real-time high-resolution performance.
5. **Session metadata:** older implementation prompt rows may remain in_progress after merge; do not silently mark done without acceptance evidence. Update status with actual verification or explicit residual risks.

## 7. Evidence record for any task

Record: revision/branch/PR, date/platform, exact command or job URL, outcome (PASS/FAIL/NOT RUN), counts and failure reason, relevant artifact/source path, compatibility/limits and next action. Use one canonical durable record and link from task/changelog. No raw giant logs, invented metrics, fake test runs, copied old results as current or self-declared success based solely on code presence. For documentation-only changes validate relative paths/links, names, examples and consistency against code; label unexecuted examples illustrative.

## 8. Expanded native contract suite

401 discoverable methods (176 new, 225 preserved). New groups: `language_contract`, `math_contract`, `vm_contract`, `graphics_contract`, `scientific_contract`. See [coverage and limitations](../../tests/README.md). CMake generates real adapters with stable Class.Method IDs, and Studio 5 discovers them through the existing JSONL sidecar; no personal tests or history are overwritten. Exact manifest count checks updated for packaging and CI. Verification: NOT RUN (connector-only authoring; compilation, individual isolation, installed Windows/Linux Studio UI and full CI unverified). Existing evidence snapshot above is historical, not evidence for this change.

Studio 5 application self-checks: 71 shared cases in `tests/studio/studioChecks.ts`, executed via the Test Lab's dedicated panel or Vitest. Workspace/session validation, notebook, editor analysis, output, plot, viewport, raster, palette, precision and selection logic are exercised without IO or persistent state. No native results are synthesized. NOT RUN; real WebView and Vitest verification remain pending.

### 2026-12-12 — Continuous Deep Zoom
IMPLEMENTED / NOT RUN: connector-only source and documentation change. No local Tauri/C++/TS build, automated test execution, benchmark, or manual desktop evidence. Existing test files untouched. Validate legacy tests, repeated center-locked zoom, pause/cancel/unmount, extended direct precision and uncertainty, tile transport, and completed PNG export before acceptance.

Navigation-only evidence at `42aaf1dc1a7b33221db104cd99b3a5300d57a113`: isolated V8 harness using retrieved deepDecimal.ts with type annotations removed; 1200 consecutive exact center-locked halvings passed (final precision 1216), legacy limit retained, adaptive transition to direct, distinct deep pixels, numeric pan round trip and anchored zoom passed. This is not a TypeScript compiler or native-renderer test. Full build/PM/UI tests remain NOT RUN (sandbox cannot resolve github.com to clone the repository).

Resource-driven follow-up: PARTIAL, isolated V8 execution of modified navigation functions (TypeScript syntax stripped) at initial scale 1e-5000, 64 exact halvings, legacy cutoff, deep sample separation, anchored zoom, pan round trip and decimal parsing passed (precision 18400, iterations 20336). This does not execute the PM kernel or compile Tauri/runner. Full native/GUI/build verification NOT RUN; check long-running cancellation and actual extended direct rendering before acceptance.

Local checkout verification: `git ls-remote https://github.com/MichaelAry/PlusMinusM.git HEAD` returned `Could not resolve host: github.com`; full build and PM tests could not be executed in this environment. No claim of native correctness or desktop acceptance.
