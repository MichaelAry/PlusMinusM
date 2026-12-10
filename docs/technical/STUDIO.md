# Архитектура PlusMinus Studio

## 1. Две оболочки, один интерпретатор

Studio 4 — default Qt/PySide6 workbench (Python 3.9+). Studio 5 — Tauri 2/Rust и React/TypeScript, версия 5.0.0-alpha.1 в manifests. Обе используют plusminus_runner и plusminus_native_tests, собранные из одного C++-ядра. Не переносить язык в Python, Rust или JS ради GUI. Отдельно работают формульные парсеры Plot Editor, которые не являются полным PM-интерпретатором. Состояние миграции: [feature parity](../migration/FEATURE_PARITY.md), [cutover](../migration/PRE_CUTOVER_VERIFICATION.md).

## 2. Studio 4

| Файлы | Зона ответственности |
|---|---|
| [studio_qt.py](../../ide/studio_qt.py), [research_shell.py](../../ide/research_shell.py), [research_theme.py](../../ide/research_theme.py) | Основное окно, docks, activity bar, пресеты, Graphite |
| [documents.py](../../ide/documents.py), [workspace.py](../../ide/workspace.py) | Документы и рабочая область |
| [highlighting.py](../../ide/highlighting.py), [source_diagnostics.py](../../ide/source_diagnostics.py), [command_palette.py](../../ide/command_palette.py) | Подсветка, диагностика, команды |
| [engine.py](../../ide/engine.py), [execution_report.py](../../ide/execution_report.py) | C++ subprocess, отчёт и данные процесса |
| [flow_analysis.py](../../ide/flow_analysis.py), [graph_view.py](../../ide/graph_view.py) | CFG по байткоду, эвристический call graph |
| [native_tests.py](../../ide/native_tests.py), [native_test_view.py](../../ide/native_test_view.py), [test_analysis_view.py](../../ide/test_analysis_view.py) | Test Lab, обнаружение, выполнение и анализ тестов |
| [analytics.py](../../ide/analytics.py) | SQLite история, метрики, baseline |
| [notebook_format.py](../../ide/notebook_format.py), [notebook_view.py](../../ide/notebook_view.py) | nbformat v4, cells и результаты |
| [git_service.py](../../ide/git_service.py), [git_view.py](../../ide/git_view.py) | Git inspection |
| [internals.py](../../ide/internals.py), [language_window.py](../../ide/language_window.py) | Навигация реализации языка и rebuild |
| [plot_editor.py](../../ide/plot_editor.py), [plot_model.py](../../ide/plot_model.py), [plot_expression.py](../../ide/plot_expression.py) | Документы pmplot, формулы, таблицы и canvas |
| [startup_diagnostics.py](../../ide/startup_diagnostics.py) | Диагностика старта, safe mode |

F5/F6/F7 — run/profile/trace. Два editor views одного документа разделяют изменения, но не курсоры. Ctrl+click переходит к реализации языка, Ctrl+Shift+I открывает internals. Сборка по исходникам, контроль stale native build. Хранение истории ~/.plusminus/studio.db; настройки QSettings("PlusMinus", "Studio4"). app.py — legacy Tkinter, не главный entrypoint. [Руководство](../../ide/README.md).

## 3. Studio 5 — frontend

Корень [apps/studio](../../apps/studio/), Vite, Monaco, Dockview, Zustand, ECharts, Cytoscape, TanStack Table/Virtual. Точные версии в [package.json](../../apps/studio/package.json) и lockfile. Не дублировать Rust DTO произвольными локальными типами.

| Область | Файлы / контракт |
|---|---|
| Shell и маршрутизация панелей | [App.tsx](../../apps/studio/src/App.tsx), [main.tsx](../../apps/studio/src/main.tsx), styles/graphite.css |
| Editor | [features/editor/EditorPane.tsx](../../apps/studio/src/features/editor/EditorPane.tsx), monaco.ts |
| State | [model/studio.ts](../../apps/studio/src/model/studio.ts), session.ts, notebook.ts |
| Source analysis | model/completion.ts, sourceDiagnostics.ts, sourceMetrics.ts, graphs.ts |
| Native API | [api/native.ts](../../apps/studio/src/api/native.ts), contracts.ts, parity.ts, visualization.ts, dynamics.ts, deepZoom.ts |
| Output | [features/output](../../apps/studio/src/features/output/), TraceReplay, present |
| Parity tools | [features/parity](../../apps/studio/src/features/parity/): TestLab, SourceTestsPanel, ProfilerPanel, ResourcePanel, HistoryPanel, GitPanel, LanguagePanel, GraphPanel, NotebookPanel |
| Plot Editor | [features/plot](../../apps/studio/src/features/plot/): document, expression, sampling, preview.worker, store, canvas, confirmation |
| Scientific tools | [features/mandelbrot](../../apps/studio/src/features/mandelbrot/), см. [scientific map](SCIENTIFIC.md) |

Document identity, source snapshot и job ID защищают от stale результата при переключении tabs/workspace. Сохранение файла — optimistic digest. Dockview/clean tab paths сохраняются локально, черновики source/notebook не гарантированно восстанавливаются после restart. Monaco модели надо dispose при закрытии. Не выполнять дорогое синхронное вычисление в React render. Plot previews исполняются Web Worker; математическое PM-ядро — нативным runner.

## 4. Studio 5 — Rust/Tauri

[Cargo.toml](../../apps/studio/src-tauri/Cargo.toml): Tauri, serde, Tokio, tokio-util, rusqlite (bundled/backup), sha2, tempfile, walkdir, sysinfo. [src-tauri/src](../../apps/studio/src-tauri/src/) — backend. lib.rs регистрирует invoke handlers, StudioState, workspace selection, task registry, проверки native freshness.

| Модуль | Ответственность |
|---|---|
| process.rs, process_tree.rs | Валидация RunRequest, allowlisted executable, stdin/EOF, capped output, decode_report, timeout/cancel |
| tasks.rs | TaskRegistry, CancellationToken, progress, terminal status |
| workspace.rs, extra_files.rs | Workspace-relative paths, digest, text/C++/notebook operations |
| language.rs | Source anchors, fingerprint, CMake rebuild |
| native_tests.rs | Discovery и независимые процессы каждого теста, shared semaphore |
| history.rs | SQLite migration, sessions, baseline, export |
| user_tests.rs | Отдельный JSON source-test bundle |
| git_view.rs | Read-only fixed Git commands |
| resources.rs | CPU/RSS backend PID, не child/webview |
| plot_files.rs | Native dialogs, authorized paths, pmplot validation |
| mandelbrot.rs, mandelbrot_tiles.rs | Scalar/orbit requests, tile planner, continuation cache, process slots |
| mandelbrot_advanced.rs, complex_dynamics.rs, deep_zoom.rs | Scientific requests, bounded transport, native exports |

Rust не доверяет TS-типам как security validation. Все входы повторно проверяются, привилегированные операции только через ограниченные команды. [Capabilities](../../apps/studio/src-tauri/capabilities/default.json) не дают общих filesystem/shell/network прав JS. Не добавлять произвольный executable path, source file path или output path в invoke без пересмотра trust boundary. [IPC](PROTOCOLS.md).

## 5. End-to-end потоки

Run:
1. UI фиксирует source, mode и job ID.
2. invoke run_source -> validation + native fingerprint + registry.
3. Rust запускает allowlisted sidecar, пишет UTF-8, закрывает stdin; одновременно читает capped stdout/stderr.
4. exit code + JSON проверяются, history persist выполняется отдельно, task завершён.
5. UI применяет только соответствующий актуальной задаче результат; compile/runtime ошибка остаётся отчётом, transport error отдельно.

Native Test Lab: --list выдаёт ID, --run ID запускает один C++ test в независимом процессе; quick/full/selected определяют состав suite. Native suite worker concurrency — отдельный global semaphore двух процессов. Cancellation и progress общие через registry, история сохраняется в SQLite. Не путать этот semaphore с Mandelbrot tile slots или go внутри VM.

Notebooks: nbformat v4, Markdown/code cells, outputs и metadata; каждый code cell — новый runner и VM. Run All — последовательность запусков, не общий persistent kernel. Не обещать переменную из предыдущей ячейки. Редактор не является Jupyter server.

Plot Editor: независимый JSON .pmplot v1, formula/points, sampling, gaps на невалидных значениях, параметры a,b,c. Не подключать массив plot событий из VM как будто это готовый pmplot. [Формат](../PLOT_EDITOR_PLAN.md).

Profiler/Graphs: opcode counts из profile/trace, trace replay до 5000, CFG из байткода, call graph эвристический. Нет breakpoint debugger, DAP, AST или live stepping. Studio 4 измеряет child resources; Studio 5 resources — Rust backend. Эти показатели нельзя напрямую сравнивать как полное потребление приложения.

## 6. Хранение и обратная совместимость

Studio 5 использует ~/.plusminus/studio-v5.db, исходный studio.db открывает read-only для SQLite Backup API миграции. Не изменять оригинал или смешивать версии. User tests — user_tests-v5.json, миграция старого bundle без уничтожения исходника. Plot last path — last-plot.json в app config; dirty data не сохраняется автоматически. Source fingerprint включает native inputs; изменение C++ требует свежих sidecar, изменение во время rebuild может сделать сборку stale. Исторический source_hash сессии и staged native fingerprint не считать одной величиной.

Реальное сохранение истории и успешное выполнение — разные события: history_error не должен скрывать результат. Обновление schema — отдельная миграция и rollback plan. Непустую SQLite миграцию проверять на копии, с row counts, integrity_check и контрольной суммой источника. Протоколы и версии см. [IPC contract](../migration/IPC_CONTRACT.md).

## 7. Что требуется при изменениях

Изменили тип данных/команду: обновить Rust serde, регистрацию lib.rs, соответствующий TS DTO/invoke, presentation/negative paths, IPC docs. Изменили язык: проверить обе IDE (completion, syntax highlighter, internals anchors, CFG/trace, native parity). Изменили файл/хранилище: определить версию, limits, atomic save/conflict/reopen/migration, данные пользователя. Изменили UI: документировать панель, путь вызова, состояние empty/running/error/cancel, keyboard/focus, ограничения и способ ручной приёмки. Не менять default launcher до выполнения [cutover checklist](../migration/PRE_CUTOVER_VERIFICATION.md).

### Expanded Test Lab manifest

The native binary lists 401 methods, including 176 additional contract methods. Groups and source anchors are generated from the same C++ TEST_METHOD declarations; the existing full/quick/selected/filtered/failed selection and history flows are reused. The total is below the 500-case request limit. A separate Studio application self-checks panel executes 71 bounded frontend contract checks in the current WebView; the same cases are exercised via Vitest. The native CLI and history remain independent. React DOM, Cargo, and actual GUI/OS integration suites remain separate. Installed GUI acceptance: NOT RUN. See [tests](../../tests/README.md).
