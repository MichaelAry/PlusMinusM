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

Для Windows используйте путь к Release executable. Тесты Qt в исторических результатах относятся к исходным коммитам.

## 3. Studio / tooling matrix

| Область | Проверки |
|---|---|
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

1. **Desktop acceptance.** Studio 5 запускается стандартными ярлыками. Результаты приёмки установщиков и миграции реальных профилей следует фиксировать отдельно.
3. **Core compatibility / robustness.** Dynamic scope, eager &&, permissive missing name/function and fractional index truncation are intentional current behavior. No general bytecode verifier, strict mode, parser/resource/thread quota or deadlock-cycle detection; no thread pool/JIT.
4. **Scientific uncertainty.** Finite orbit tests do not prove membership; finite-time Lyapunov not proof of chaos; Newton local candidates not certified; Deep Zoom estimates not interval certificates. No claimed real-time high-resolution performance.
5. **Session metadata:** older implementation prompt rows may remain in_progress after merge; do not silently mark done without acceptance evidence. Update status with actual verification or explicit residual risks.

## 7. Evidence record for any task

Record: revision/branch/PR, date/platform, exact command or job URL, outcome (PASS/FAIL/NOT RUN), counts and failure reason, relevant artifact/source path, compatibility/limits and next action. Use one canonical durable record and link from task/changelog. No raw giant logs, invented metrics, fake test runs, copied old results as current or self-declared success based solely on code presence. For documentation-only changes validate relative paths/links, names, examples and consistency against code; label unexecuted examples illustrative.

## 8. Expanded native contract suite

401 discoverable methods (176 new, 225 preserved). New groups: `language_contract`, `math_contract`, `vm_contract`, `graphics_contract`, `scientific_contract`. See [coverage and limitations](../../tests/README.md). CMake generates real adapters with stable Class.Method IDs, and Studio 5 discovers them through the existing JSONL sidecar; no personal tests or history are overwritten. Exact manifest count checks updated for packaging and CI. Verification: NOT RUN (connector-only authoring; compilation, individual isolation, installed Windows/Linux Studio UI and full CI unverified). Existing evidence snapshot above is historical, not evidence for this change.

Studio 5 application self-checks: 71 shared cases in `tests/studio/studioChecks.ts`, executed via the Test Lab's dedicated panel or Vitest. Workspace/session validation, notebook, editor analysis, output, plot, viewport, raster, palette, precision and selection logic are exercised without IO or persistent state. No native results are synthesized. NOT RUN; real WebView and Vitest verification remain pending.

## Studio 5 3D 2026-12-12

Linux x86_64, локальные изменения поверх `08ea170`, Rust 1.100.1, Node 26.13.0. [Запись задачи](../agent/prompts/2026/12/20261212-studio-surfaces.md).

- VERIFIED — `bash -n Start-PlusMinus-Studio5.sh` и `bash Start-PlusMinus-Studio5.sh --check`. Сборка CMake Release в соседнем каталоге с хешем пути, stage-native.mjs и `ctest --test-dir build/studio5-auto-linux-11bbac1c7618 --output-on-failure`, 9/9.
- VERIFIED — из apps/studio команды `cargo test --manifest-path src-tauri/Cargo.toml --offline --locked -j 1` (51/51), `cargo build --manifest-path src-tauri/Cargo.toml --offline --locked -j 1`, `npm test -- --maxWorkers=2` (148/148), `npm run build:ui`. Vite предупреждает о модулях больше 500 кБ, ленивый SurfacePanel занимает 550,66 кБ (gzip 137,14 кБ).
- VERIFIED — временная проверка локального Vite с отладочным Tauri и WebKitGTK. Открыть Mandelbrot Explorer, дождаться Ready, выбрать 3D surfaces, затем Ripples. WebGL drawElements получил 292230 и 98304 индекса соответственно, getError вернул 0 в обоих случаях.
- NOT RUN — Windows, macOS, установка дистрибутива, сравнительный тест FPS и времени запуска.

## Потоки и фракталы 2026-12-12

Linux x86_64, изменения на базе `08ea170`, [задача](../agent/prompts/2026/12/20261212-thread-fractals.md).

- VERIFIED — в apps/studio `npm test -- --maxWorkers=2` прошли 152 теста. Проверены независимые курсоры потоков, восстановление порядка тайлов и симметрии, 1000 уровней углубления и возврата для обеих фигур, десятичные координаты и отказ за пределом Deep Zoom. `npm run lint:types` и `npm run build:ui` прошли, предупреждение Vite о размере модулей сохраняется. SurfacePanel 564,35 кБ, gzip 142,09 кБ.
- VERIFIED — временная проверка в отладочном Tauri с локальным Vite. В Results подставлен реальный JSON runner для examples/mandelbrot.pm, наблюдались 5120 событий, 32 рисовавших потока, 33 пункта легенды с All. В Explorer 60/60 тайлов четырёх слотов, 8000 экземпляров губки, 4096 тетраэдров, масштаб 3² × 1,15, пересчёт Deep Zoom 80 × 60 с шагом 0,004375. Зарегистрированные вызовы WebGL вернули код ошибки 0.
- NOT RUN — Windows, macOS, тесты производительности и рендер при предельной точности 10⁻¹⁰⁰.

## Соседи 3D 2026-12-12

Linux x86_64, рабочее дерево поверх `08ea170`. [Исправление задачи](../agent/prompts/2026/12/20261212-thread-fractals.md).

- VERIFIED — из apps/studio команды `npm test -- --maxWorkers=2` (154/154), `npm run lint:types`, `npm run build:ui`. Проверены пустоты и переходы между родителями, выбор соседней ячейки, идентичность матриц при возврате, 1000 уровней в обе стороны. Vite предупреждает о размере модулей.
- VERIFIED — отдельная 3D-панель в WebKitGTK через локальный Vite. Для губки WebGL зарегистрировал 8000 → 9520 → 10000 → 9520 экземпляров при двух приближениях и возврате. Для тетраэдра зарегистрированы 4096 → 7168 экземпляров при первом приближении. Ошибок WebGL в этих вызовах нет.
- NOT RUN — повторный тест в полном приложении Tauri (порт 1420 занят), Windows и macOS.

## Удаление Qt 2026-12-12

Linux x86_64, рабочее дерево поверх `08ea170`. [Запись задачи](../agent/prompts/2026/12/20261212-retire-qt.md).

- VERIFIED — `sh Start-PlusMinus.sh --check` запускает проверку Studio 5. Обе desktop-записи прошли desktop-file-validate. Bash проверил синтаксис загрузчиков Linux и macOS.
- VERIFIED — сборка CMake Release с src/cli/runner.cpp, CTest 9/9, staging sidecar-процессов и `node scripts/smoke-native.mjs --build-dir build/studio5-auto-linux-11bbac1c7618`. Проверка runner прошла вне песочницы. В песочнице передача stdin дочернему процессу Node завершилась по таймауту. Содержимое runner совпадает с исходным файлом в HEAD.
- VERIFIED — `cargo test --manifest-path apps/studio/src-tauri/Cargo.toml --offline --locked -j 1` (51/51, включая сверку отпечатка и чтение старых данных), `npm --prefix apps/studio test -- --maxWorkers=2` (154/154).
- NOT RUN — отдельный запуск графического окна через новые точки входа, запуск на Windows и macOS, упаковка и установка.

## Объёмные фракталы 2026-12-12

Linux x86_64, рабочее дерево поверх `08ea170`. [Запись задачи](../agent/prompts/2026/12/20261212-volume-fractals.md).

- VERIFIED — из apps/studio прошли `npm run lint:types`, `npm test -- --maxWorkers=2` (154/154) и `npm run build:ui`. Vite сохраняет предупреждение о размере отдельных модулей.
- VERIFIED — ручная проверка построителя очереди через Node.js. Для четырёх размеров, включая единичный пиксель и частичные крайние тайлы, все пиксели покрыты ровно один раз. Тайл с ближайшим к центру положением идёт раньше.
- VERIFIED — панель в WebKitGTK через локальный Vite. WebGL отрисовал Mandelbulb, при приближении пересчитал 112 тайлов, затем отрисовал Quaternion Julia. После Cancel счётчик оставался неизменным, повторный Render прошёл до 112/112. Проверены изображения обеих фигур, прочитанные из буфера WebGL. Зарегистрированных ошибок WebGL нет.
- NOT RUN — установленные сборки, Windows и macOS, замеры частоты кадров на разных GPU.

## Фракталы и раскраска потоков 2026-12-12

Linux x86_64, рабочее дерево поверх `08ea170`. [Запись задачи](../agent/prompts/2026/12/20261212-four-fractals-workers.md).

- VERIFIED — `npm run lint:types`, `npm test -- --maxWorkers=2` (145/145), `npm run build:ui`. Тесты удалённой панели 3D surfaces исключены вместе с её кодом. Сборка содержит отдельный скрипт объёмного CPU Worker. Предупреждение Vite о размере отдельных модулей сохраняется.
- VERIFIED — WebKitGTK через локальный Vite. GPU отрисовал Mandelbox и губку Менгера, по 32/32 тайла. Режим CPU при ширине 640 пикселей отрисовал обе фигуры по 98/98 тайлов, распределённых между четырьмя исполнителями. При отмене Mandelbox счётчик остался на 4/98, повторный запуск завершился. Снимок из буфера WebGL подтвердил видимость границ и подсветки тайлов.
- NOT RUN — Windows, macOS и установленные сборки.

## Shimanski Fractal 2026-12-12

Linux x86_64, рабочее дерево поверх `08ea170`.

- VERIFIED — `npm run lint:types`, `npm test -- --maxWorkers=2` (145/145), `npm run build:ui`.
- VERIFIED — в WebKitGTK через локальный Vite обе реализации завершили по 98 тайлов при ширине 640 пикселей. В режиме CPU после отмены счётчик остался на 5/98, повторный запуск завершился. Просмотрен кадр из буфера WebGL, в зарегистрированных вызовах ошибок WebGL нет.
- NOT RUN — Windows, macOS и установленные сборки.
