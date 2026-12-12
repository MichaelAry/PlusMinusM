# Техническая история изменений

Append one entry for every code/config/infrastructure/docs change or coherent PR. Date, revision/PR, summary, paths and canonical doc, behavior/compatibility, actual verification and open risks. For minor changes a single line is sufficient. Keep newest entries first; link to old entries and archived prompt records rather than copy large specs.

## 2026-12-12 — Shimanski Fractal

Добавлен объёмный фрактал со скрученными каналами, рекурсией по октантам и регулировкой глубины. [Формула и настройки](SCIENTIFIC.md#shimanski-fractal). [Проверка](VERIFICATION.md#shimanski-fractal-2026-12-12).

## 2026-12-12 — Дополнительные фракталы и карта потоков

3D Fractal Explorer получил Mandelbox, губку Менгера и раскраску по реальным CPU Workers. Старая панель 3D surfaces удалена. [Режимы рендера](SCIENTIFIC.md#11-объёмные-фракталы-с-рендером-по-тайлам). [Проверки](VERIFICATION.md#фракталы-и-раскраска-потоков-2026-12-12).

## 2026-12-12 — Объёмные фракталы

Mandelbrot Explorer открывает отдельный GPU-рендер Mandelbulb и Quaternion Julia на Three.js. Предпросмотр уточняется тайлами по мере расчёта. [Математика, настройки и ограничения](SCIENTIFIC.md#11-объёмные-фракталы-с-рендером-по-тайлам). [Проверки](VERIFICATION.md#объёмные-фракталы-2026-12-12).

## 2026-12-12 — Переход на Tauri

Из рабочего дерева удалены Qt/Tkinter IDE, Python-загрузчик, инструменты сборки PyInstaller и Qt workflow. Стандартные ярлыки запускают Studio 5. C++ runner перенесён в src/cli/runner.cpp. Rust и stage-native.mjs учитывают его в отпечатке исходников. [Запуск и совместимость](OPERATIONS.md#3-выбор-точки-входа). [Проверки](VERIFICATION.md#удаление-qt-2026-12-12).

## 2026-12-12 — Соседи при масштабировании

В классе геометрических моделей прежней панели исправлена потеря соседей при переходе на новый уровень губки Менгера и тетраэдра Серпинского. [Окно детализации](SCIENTIFIC.md#10-наблюдение-за-тайлами-и-углубление-в-3d) и [проверки](VERIFICATION.md#соседи-3d-2026-12-12). IPC и форматы данных прежние.

## 2026-12-12 — Многопоточная отрисовка и фракталы

В рабочем дереве на базе `08ea170` появились [Drawing](../PLOT_PROTOCOL.md#просмотр-потоков-в-studio-5), [карта исполнителей, 3D-воспроизведение, рекурсивные фигуры и Deep Zoom рельефа](SCIENTIFIC.md#10-наблюдение-за-тайлами-и-углубление-в-3d). Форматы данных сохранены. [Проверки](VERIFICATION.md#потоки-и-фракталы-2026-12-12).

## 2026-12-12 — Studio 5 и 3D-графики

На базе `08ea170` добавлены [поверхности Three.js](SCIENTIFIC.md#9-интерактивные-поверхности-studio-5), убрана лишняя копия тайлов, добавлен [краткий список истории](PROTOCOLS.md#сводка-запусков-studio-5). [Linux launcher и Cargo](OPERATIONS.md#перенос-проекта-на-linux) учитывают перенос дерева проекта и сборку настольного бинарника. В Rust убраны неиспользуемые импорты, видимость Chunk согласована с Message::Tile. [Проверки](VERIFICATION.md#studio-5-3d-2026-12-12).

## 2026-12-11 — Optional Chaos visual launcher

- Added scripts/chaos_launcher.py, integrated via launch.py and Studio 5 Linux/Windows bootstraps. Each normal source launch offers nonblocking graphical confirmation in the companion process; only explicit approval activates the animation. Decline/close/Esc/30-second timeout skips it; --disable suppresses the offer. After approval, the companion creates 50 small independent Tk windows (plus control), requests mapping in one event-loop turn, and animates gradual color transitions. All close together via Esc, any window close, or 15-second timeout. Both IDEs and interpreter unchanged; no bulk file writes, volume overrides or rapid flashing.
- See [operations](OPERATIONS.md#41-optional-chaos-visual-demo-source-launchers). Desktop and automated execution: NOT RUN; manual verification remains required.

## 2026-12-11 — documentation baseline (this documentation change)

- Added canonical technical index, language/bytecode/VM reference, Studio and protocol map, scientific algorithms, operations, verification ledger, agent documentation policy.
- Source baseline master d7e133c00030c48a2f1beb486077c0f0798451e7, after #32. No changes to interpreter, Studio or automated tests. Existing feature-specific documents retained and cross-linked; stale references corrected where identified.
- Source review and new relative link validation; no execution benchmark or installed GUI test performed as part of this documentation change. See [VERIFICATION](VERIFICATION.md) for observed #32 evidence and Qt anchor regression.
- Agent requirement: documentation is mandatory in the same change; [AGENT_GUIDE](AGENT_GUIDE.md) contains checklist and template.

## PR #32 — Core VM optimization

PreparedInstruction, dense IDs, dynamic local slot restoration, real arithmetic fast path, pre-resolved 42 Math names, array lock striping, call frame isolation, structured child ownership/errors, numeric validation. Paths: include/plusminus, src/compiler, src/vm, tools/bench_vm.py, core-performance.yml. Public opcode set and runner schema preserved; return/lock/error behavior corrected. [Core guide](../CORE_VM_OPTIMIZATION.md), [language](LANGUAGE.md), [verification](VERIFICATION.md). Merged; actual desktop test failure and benchmark artifact noted separately.

## PR #31 — Deep Zoom Engine

Canonical fixed-point PM limbs 32–128 decimal places; guarded reference perturbation, quadratic prefix, two-step BLA, tile-local reference, direct fallback/verification, exact decimal navigation and diagnostic layers. Paths: examples/mandelbrot_deep_zoom.pm, deep_zoom.rs, DeepZoomPanel/deep* TS. [Guide](../DEEP_ZOOM_ENGINE.md). Merged; bounded experimental mode, not certified interval or unlimited precision. No current GUI completion claim.

## PR #30 — Complex Dynamics Research Lab

Orbit sensitivity and shifted finite-time stability, paired Julia, real bifurcations, damped Newton periodic cycles/center candidates, CSV and linked charts. Paths: examples/complex_dynamics_research.pm, complex_dynamics.rs, ResearchLab/ResearchPlots/research*. [Guide](../COMPLEX_DYNAMICS_RESEARCH_LAB.md). Merged; numerical candidates, not proofs.

## PR #29 — Advanced Mandelbrot Rendering

Scientific fields (smooth, distance, traps, period, relief), linear-RGB supersampling, gradients, bounded PNG, Channel transport. Paths: examples/mandelbrot_advanced.pm, mandelbrot_advanced.rs, AdvancedRenderingPanel/advanced*. [Guide](../ADVANCED_MANDELBROT_RENDERING.md). Merged; separate scalar and advanced state, no real-time promise.

## PR #28 — High Performance Mandelbrot

Cached squares, conservative analytic interior, exact machine Brent, isolated tile workers, symmetry, LRU continuation, diagnostics. Paths: examples/mandelbrot_interactive.pm, mandelbrot_tiles.rs, PerformancePanel/tileJobs/performance. [Guide](../HIGH_PERFORMANCE_MANDELBROT.md). Merged; finite semantics, measure actual speed.

## PR #27 — Mandelbrot Explorer

Generic raster/series builtins and wire, interactive raster/orbit, local LUT and camera, Studio 5 panel. Paths: raster.hpp, VM builtins, runner, mandelbrot.rs, MandelbrotPanel/OrbitPanel. [Guide](../MANDELBROT_EXPLORER.md). Merged; original vector example and Studio 4 retained.

## Earlier milestones

PR #26 Math complex arithmetic and thread-tagged plot; [drawing protocol](../PLOT_PROTOCOL.md). Studio 5 migration PR #21–#23 and subsequent parity; [historical parity ledger](../migration/FEATURE_PARITY.md), [cutover gate](../migration/PRE_CUTOVER_VERIFICATION.md). This is an index, not retrospective proof of current test outcomes. Historical agent decisions and records: [agent INDEX](../agent/INDEX.md).

## 2026-12-11 — Expanded contract tests

- Added 176 separately registered C++ language, Math, VM, graphics and scientific contract tests; preserved 225 original IDs. New total 401. Updated CMake/generator, smoke/isolation/package checks and Test Lab manifest documentation. No production language semantics changed.
- Added separate Studio frontend Test Lab selection tests. Native GUI discovery is via existing sidecar, not an assertion that frontend tests are native C++ tests. Verification: NOT RUN; see [VERIFICATION](VERIFICATION.md) and [coverage](../../tests/README.md).

- Added 71 shared bounded application self-checks and a separate runnable Studio 5 Test Lab section; same cases under Vitest. In-process results are ephemeral and distinct from native results. Vite dev access limited to the explicit tests/studio directory in addition to its workspace. NOT RUN.

## 2026-12-12 — Continuous Deep Zoom
Studio 5 completion-driven auto zoom, exact center lock, Adaptive decimal precision, extended direct PM kernel with fixed-point error envelope, bounded progressive preview, and pause/cancel lifecycle. Legacy compatibility retained; resource ceilings and verification limitations in [Deep Zoom](../DEEP_ZOOM_ENGINE.md). NOT RUN: compilation, automated tests and desktop acceptance.

The ordinary Explorer also hands off inward zoom at its binary64 navigation limit to Adaptive Deep Zoom; imported coordinates retain their original numerical precision only.

Navigation-only smoke: PARTIAL, 1200 exact halvings and extended navigation invariants passed at `42aaf1dc1a7b33221db104cd99b3a5300d57a113`. Native build/render and GUI NOT RUN; see [verification](VERIFICATION.md).

## Resource-driven Deep Zoom follow-up
Removed the Adaptive 4096-digit/1024-iteration application ceilings, fixed generated-series timeout/source cap and Deep worker cap of eight. Dynamic limb sizing, iteration growth, fixed-memory color evaluation and compact native series mode; normal execution validation retained. Navigation-only smoke PARTIAL; native and GUI NOT RUN. See [Deep Zoom](../DEEP_ZOOM_ENGINE.md).
