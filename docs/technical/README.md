# PlusMinusM — техническая документация

Базовая ревизия описания: `d7e133c00030c48a2f1beb486077c0f0798451e7` (master после объединения PR #32). Это документация текущей реализации, не спецификация будущего языка. Состояние тестов фиксируется отдельно в [Verification and status](VERIFICATION.md). При расхождении документа с исходниками не угадывать: проверить конкретную реализацию и исправить документ в том же изменении.

## Навигация

| Документ | Для чего читать |
|---|---|
| [Language reference](LANGUAGE.md) | Полный поддерживаемый синтаксис, семантика типов, операторов, функций, массивов, потоков и Math |
| [Core architecture](CORE.md) | Компилятор, Value, VM, подготовка инструкций, управление памятью, конкурентность, API |
| [Bytecode reference](BYTECODE.md) | Полный набор OpCode, эффект на стек, переходы, трасса и правила совместимости |
| [Studio architecture](STUDIO.md) | Обе редакции, дерево модулей, редактор, тесты, аналитика, история, Notebook, Plot Editor |
| [Protocols and data](PROTOCOLS.md) | CLI, runner JSON, IPC, файлы, лимиты, жизненный цикл задач |
| [Scientific computing](SCIENTIFIC.md) | Карта математических режимов, алгоритмы, форматы и взаимосвязи |
| [Build and operations](OPERATIONS.md) | Сборка, запуск, упаковка, диагностика, безопасность и восстановление |
| [Verification and status](VERIFICATION.md) | Матрица тестирования, benchmark, доказательства и открытые ограничения |
| [Agent development guide](AGENT_GUIDE.md) | Маршруты по исходникам, Definition of Done, правило документирования, шаблоны |
| [Change log](CHANGELOG.md) | Хронология существенных изменений, доказательства и обновление документации |

## Что представляет собой система

PlusMinus — интерпретируемый численный язык на C++20. Компилятор строит стековый байткод; виртуальная машина выполняет его, поддерживает вещественную и комплексную арифметику, массивы, пользовательские функции и параллельные вызовы. PlusMinus Studio — две настольные оболочки одной реализации языка. Studio 4 (Python/PySide6) остаётся стандартным запуском; Studio 5 (Tauri 2/Rust + React/TypeScript) — отдельная alpha-редакция. Наличие кода не означает завершённую приёмку установленного приложения.

```mermaid
flowchart TD
    PM[".pm / UTF-8 source"] --> C["C++ Compiler"]
    C --> BC["Command[] / stack bytecode"]
    BC --> V["VM::prepare + executeThread"]
    V --> M["Math / arrays / concurrency"]
    V --> D["Output / plot / raster / series"]
    D --> R["plusminus_runner / one-shot JSON"]
    R --> Q["Python adapter / Studio 4"]
    R --> T["Rust process adapter / Studio 5"]
    T --> U["React + Monaco + Dockview"]
    E["Canonical examples/*.pm"] --> R
    N["plusminus_native_tests / JSONL"] --> Q
    N --> T
```

## Источники и границы

Эта папка объединяет факты в одну карту и дополняет их ссылками, не подменяя подробные канонические контракты:
- [Корневой README](../../README.md), [Studio 4](../../ide/README.md), [Studio 5](../../apps/studio/README.md).
- [IPC](../migration/IPC_CONTRACT.md), [рисование](../PLOT_PROTOCOL.md), [Plot Editor и pmplot](../PLOT_EDITOR_PLAN.md).
- [Mandelbrot Explorer](../MANDELBROT_EXPLORER.md), [High Performance](../HIGH_PERFORMANCE_MANDELBROT.md), [Advanced Rendering](../ADVANCED_MANDELBROT_RENDERING.md), [Research Lab](../COMPLEX_DYNAMICS_RESEARCH_LAB.md), [Deep Zoom](../DEEP_ZOOM_ENGINE.md), [Core VM](../CORE_VM_OPTIMIZATION.md).
- [План миграции](../migration/STUDIO5_PLAN.md), [feature parity](../migration/FEATURE_PARITY.md), [чек-лист переключения](../migration/PRE_CUTOVER_VERIFICATION.md).
- [AGENTS.md](../../AGENTS.md), [project-memory index](../agent/INDEX.md), [handoff](../agent/STATE.md). Исторические планы и записи сессий — не источник актуального поведения.

Новые технические факты обновляются в каноническом документе и затронутых представлениях. Не копировать большие разделы без необходимости; использовать ссылки. Политика обязательна для всех агентов и изменений в коде, конфигурации, зависимостях, алгоритмах, интерфейсах и инфраструктуре.
