# Протоколы, форматы и границы доверия

Канонические детали: [runner/Tauri IPC](../migration/IPC_CONTRACT.md), [plot protocol](../PLOT_PROTOCOL.md), [pmplot](../PLOT_EDITOR_PLAN.md). Здесь единая карта со ссылками на источники.

## 1. Нативный runner

[ide/runner.cpp](../../ide/runner.cpp). CLI plusminus_runner [run|compile|profile|trace]; без mode — run. Одна программа в stdin до EOF. Stdout — ровно один JSON объект с переводом строки; print пишет в поле output, а не произвольные строки в stdout. Exit 0/ok=true, 1/ok=false — compile/runtime error, 2 — неверный mode/usage; crash, timeout и нарушенный JSON — transport failure. Не смешивать с native test CLI.

| Поле | Тип и назначение |
|---|---|
| ok | bool |
| output | string, print output, может быть пустым |
| result | string, numeric double result; "0" не отсутствие |
| variables | string, sorted global listing, массивы до 200 preview элементов |
| bytecode | string, compiler listing |
| error | string, пустая при успехе |
| diagnostics | array, severity/phase/message/line/column |
| metrics | compile_ms, execute_ms, program_instructions, executed_instructions, opcode_hits |
| trace | array ip/opcode/thread/stack_depth |
| trace_truncated | bool |
| plot | events/truncated/threads |
| raster | null или versioned frame |
| series | null или versioned series |

Compile не выполняет VM. Profile и trace включают executed counts, только trace записывает события. При runtime error output/plot могут сохраниться, vars/result и profile/trace не обещаны. Runtime line/column обычно 0 (нет source mapping), compile позиции 1-based. Метрики с 0 и null следует различать; старые runner reports могут не иметь plot/raster/series. Не считать текст variables структурированным сериализованным Value.

Минимальный пример вызова Unix:

~~~sh
printf '%s' 'print(2+3);' | ./build/native/plusminus_runner run
printf '%s' '2+3' | ./build/native/plusminus_runner profile
~~~

Второй пример возвращает result "5"; первый print output "5\n", result "0". Shell pipeline не меняет формат stdin.

## 2. Графические и численные данные

plot: events = {thread,kind,x,y[,x2,y2]}; kind point (соединяемая точка), dot, line. Порядок внутри одного потока сохраняется, порядок между потоками недетерминирован; thread 0 главный. PlotEventLimit 50000, truncated если события отбрасывались. clear сбрасывает только plot buffer и dropped count. Nonfinite coordinates преобразуются runner в 0 для корректного JSON. plot thread IDs и trace thread IDs — независимые счётчики.

Raster: emit_frame(width,height,array), version 1, dimensions 1..4096, максимум 540000 pixels, exact array length W*H, row-major, конечные integer 0..65535. Base64 u16-le, байты распаковывать явно little-endian. Для двух пикселей [1,256] байты 01 00 00 01. Не умножать размеры без предварительных bounded checks. Series: emit_series(stride,array), version 1, stride 1..16, непустой массив до 8192 конечных double, длина кратна stride. Semantics строк определяет потребитель, не generic VM. Снимки immutable после emit, по одному каждого вида, только main thread; sync producers. VM reset при каждом run.

~~~json
{"raster":{"version":1,"width":2,"height":1,"format":"u16-le","encoding":"base64","data":"AQAAAQ=="},"series":{"version":1,"stride":2,"values":[1,2,3,4]}}
~~~

Это пример полей, не полный runner report. [raster.hpp](../../include/plusminus/raster.hpp) содержит фактические границы. Не ослаблять проверку данных при добавлении визуализации.

## 3. Native test CLI

plusminus_native_tests --list / --run Class.Method / --suite quick|full. JSON Lines, а не одноразовый runner JSON; --run проверяется по exact ID, status PASS и exit 0. Registry generated из исходных TEST_METHOD, 401 методов (225 исходных и 176 контрактных). Список и suite flags — авторитетны для discovery. [CMake](../../CMakeLists.txt), [portable adapter](../../tests/portable/main.cpp), [generator](../../tools/generate_native_tests.py). Не считать число CTest targets числом нативных методов; smoke и standalone suites отдельные.

## 4. Tauri IPC

Top-level invoke аргументы camelCase по Rust/Tauri; вложенные DTO use snake_case. [native.ts](../../apps/studio/src/api/native.ts), [contracts.ts](../../apps/studio/src/api/contracts.ts), parity.ts, visualization.ts, dynamics.ts, deepZoom.ts; [lib.rs](../../apps/studio/src-tauri/src/lib.rs) registrations.

| Группа | Команды |
|---|---|
| Workspace | choose_workspace, list_workspace, open_source, create_source, save_source |
| Run | engine_status, native_test_status, run_source, cancel_run |
| Task introspection | task_snapshot, list_tasks |
| Native tests | list_native_tests, start_native_suite |
| History | history_overview, recent_runs, native_sessions, session_results, set_native_baseline, compare_native_sessions, export_history |
| Other docs | open_workspace_document, save_workspace_document, create_notebook |
| Internals | git_summary, language_targets, rebuild_native, native_source_stale |
| User tests | list_user_tests, save_user_tests, import_user_tests, export_user_tests |
| Resources | resource_snapshot |
| Plot | open_plot, save_plot, remember_plot, restore_plot |
| Fractals | render_mandelbrot, mandelbrot_source, render_mandelbrot_tiles, clear_mandelbrot_cache |
| Advanced | render_mandelbrot_advanced, mandelbrot_advanced_source, save_mandelbrot_png |
| Dynamics | run_complex_dynamics, complex_dynamics_source, save_dynamics_csv |
| Deep zoom | render_deep_zoom, deep_zoom_source |

RunRequest {job_id,source,mode,timeout_ms}; RunResponse {job_id,report,exit_code,wall_ms,stderr,history_error}. Rust returns validated native report; stderr separate pipe; history_error nullable. Native language error returns report, not malformed transport. Commands for render use structured parameters and embedded canonical .pm, not arbitrary supplied kernels. See [scientific protocols](SCIENTIFIC.md).

## 5. Жизненный цикл задач

TaskRegistry register(job_id,kind,total) creates token, running; advance updates done/passed/failed with bounds, rejects finished or excess progress. cancel_run signals cancel_requested; complete terminal completed/canceled/error, records optional session/error. Snapshot fields: job_id,kind,status,done,total,passed,failed,session_id,error,created_at_ms. Limit 512 entries; when full evict oldest terminal records toward 255, never active; reject if still full. Duplicate ID rejected while retained. Registry in memory survives frontend unmount, not app restart. Native test/dynamics progress via Channel, tile v1 uses event, advanced and deep use Channel; stale generation and job ID must be checked by consumer. Terminal response/replay is authoritative where applicable, do not treat last progress message as success.

## 6. Limits

| Объект | Ограничение | Источник |
|---|---:|---|
| Source file | 2 MiB | workspace |
| Runner request source | 1 MiB UTF-8 bytes | process.rs |
| Stdout | 8 MiB | process.rs |
| Stderr | 256 KiB | process.rs |
| Request timeout | 100..300000 ms | process.rs |
| job_id | 8..80 ASCII alphanumeric/hyphen | process.rs |
| Trace | 5000 events | vm.hpp |
| Plot | 50000 events | plot.hpp |
| Raster | 4096 each dimension; 540000 pixels | raster.hpp |
| Series | 8192 values, stride 1..16 | raster.hpp |
| Plot document | 2 MiB, 16 series, 10000 points, formula <=512 chars | pmplot v1 |
| Native test suite parallelism | 2 independent processes globally for native test suites | native_tests.rs |
| Task records | 512 | tasks.rs |

These are layer-specific caps, not a universal VM memory/thread/instruction quota. Direct C++ runner invoked outside Studio has no Rust caps. Interactive kernels have additional per-experiment bounds. All calculations on bytes, not JS string length, at Rust boundary.

## 7. Files, permissions, cancellation

Source path must be workspace-relative, appropriate extension, canonical parent/target under root; optimistic expected digest and process-local serialized write. Symlink checks reduce escape risk but do not claim perfect TOCTOU protection. Native dialogs authorize selected plot paths/export destinations; not a generic arbitrary write interface. New path for history export must not already exist. PNG and CSV scientific exporters validate bounded payload, native save dialog and temporary file. Do not mix legacy and v5 DB. See [Studio architecture](STUDIO.md).

Child binaries selected only plusminus_runner or plusminus_native_tests from trusted sidecars/developer paths. Unix process group, Windows taskkill /T /F best-effort cleanup; no guaranteed adversarial sandbox. Cancellation means stop requested/terminal outcome, not successful native report. Never grant unrestricted shell/network/fs from frontend. For untrusted source use OS-level sandbox/permissions and resource quotas outside this application. No network service or persistent VM protocol.

### Internal generated Deep Zoom series
`process::execute_generated_series` invokes the native `run-series` mode (same report schema, empty variables/bytecode strings) with cancellation but without the ordinary user-source length limit or fixed deadline. It is not a new exposed Tauri command or public RunMode. Ordinary run/compile/profile/trace limits remain unchanged. Output caps and bounded per-tile series are retained. Deep precision/iterations use finite u32 DTOs; workers are clamped to host parallelism.
