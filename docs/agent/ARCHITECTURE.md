# Архитектура

Каноническая техническая карта: [docs/technical](../technical/README.md); подробные [ядро](../technical/CORE.md), [байткод](../technical/BYTECODE.md), [Studio](../technical/STUDIO.md), [протоколы](../technical/PROTOCOLS.md), [научные модули](../technical/SCIENTIFIC.md). Ниже — короткий навигационный обзор.

- [Компилятор](../../src/compiler/) преобразует исходник в байткод. [VM](../../src/vm/) исполняет его, включая конкурентные программы, Math и вывод событий рисования. [Публичный API](../../include/plusminus/) доступен из статического ядра C++20.
- [Нативный runner](../../ide/runner.cpp) связывает ядро с настольными приложениями и отдаёт результаты в JSON. Протокол рисования описан в [PLOT_PROTOCOL](../PLOT_PROTOCOL.md).
- Studio 4 использует [Python и Qt/PySide6](../../ide/README.md). Studio 5 использует [React/TypeScript и Rust/Tauri](../../apps/studio/README.md). Контракт IPC описан в [документации миграции](../migration/IPC_CONTRACT.md).
- Studio 5 ведёт отдельную SQLite-базу. Приёмка миграции на непустых данных и отката описана в [чек-листе](../migration/PRE_CUTOVER_VERIFICATION.md). Дочерние процессы исполняются с правами пользователя.

- [Mandelbrot Explorer](../MANDELBROT_EXPLORER.md): канонический `.pm` исполняется существующей VM; пакетные растровые снимки передаются runner в Base64, Tauri проверяет и управляет задачами, React визуализирует. Статус приёмки ведётся отдельно; Studio 4 остаётся запуском по умолчанию.

- [High Performance Mandelbrot](../HIGH_PERFORMANCE_MANDELBROT.md): bounded independent native tile processes, exact coordinate-key LRU, PM continuation and Brent detection, progressive event/replay, diagnostics. No VM-wide optimization or change to Studio 4.

- [Advanced Mandelbrot Rendering](../ADVANCED_MANDELBROT_RENDERING.md): separate PM scientific field kernel, bounded channel streaming, linear-RGB supersampling, local palette/lighting, native dialog PNG export. Fast scalar path retained.

- [Complex Dynamics Research Lab](../COMPLEX_DYNAMICS_RESEARCH_LAB.md): canonical PM orbit/Julia/bifurcation/Newton kernels, bounded shared native scheduling, synchronized graphs and numeric CSV. No changes to Studio 4 or generic VM instructions.

- [Deep Zoom Engine](../DEEP_ZOOM_ENGINE.md): fixed decimal limb arithmetic in PM, shared/tile-local reference, guarded perturbation, quadratic prefix, two-step BLA, direct fallback and differential verification; exact BigInt navigation only in UI.

- [Core VM optimization](../CORE_VM_OPTIMIZATION.md): prepared dense symbol/call resolution, dynamic binding restoration, scalar fast paths, alias-aware array stripes, structured thread groups and local profile counters. Public runner protocol and opcode set retained; explicit error/return semantics corrected.
