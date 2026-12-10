# Руководство агента-разработчика

Обязательная политика: [AGENTS.md](../../AGENTS.md). Это рабочая карта и Definition of Done; она дополняет managed Project Development OS, не заменяет профиль/разрешения. Пользовательская задача определяет scope; backlog не авторизация. Все изменения документируются в том же diff/PR.

## 1. Старт новой задачи (экономия контекста)

1. Определить точную ревизию, branch, рабочее дерево и существующий PR; не предполагать, что предыдущая работа merged.
2. Прочитать AGENTS.md, [индекс](README.md), [STATE](../agent/STATE.md), один активный prompt и только релевантные разделы. При наличии project-memory использовать предписанные команды; при недоступности вручную записать ограничения. Не загружать весь архив и историю.
3. Определить задачу/границы/риски/acceptance; один prompt record на запрос и owning session; переиспользовать уточнения, не создавать дубликаты.
4. Найти фактический source entrypoint, consumers, существующие tests/docs, контракт. Если описание устарело, сверить код. Не считать старое сообщение агента доказательством.
5. Составить пропорциональный план. Не переписывать посторонние компоненты, не менять dependencies, tests, permissions, Git history без необходимой авторизации. Не начинать неподтверждённые backlog items.

## 2. Быстрые маршруты по типу изменения

| Задача | Начать здесь | Затем проверить | Документация |
|---|---|---|---|
| Синтаксис/операторы | src/compiler/scanner.cpp, expressions.cpp, statements.cpp | bytecode, executor, Math, обе IDE syntax/completion/anchors | LANGUAGE + BYTECODE + CORE |
| VM/local vars/calls | vm.hpp, vm.cpp, executor.cpp | dynamic scope, recursion, return base, Math, profile/trace, native tests | CORE + LANGUAGE при semantic changes |
| Math builtin | math.hpp, mathlib.cpp, builtins.cpp | resolve enum + dispatch + arity/types, ide/internals.py и language.rs, completions | LANGUAGE + CORE, PLOT_PROTOCOL при math/drawing |
| Arrays/concurrency | value.hpp, executor.cpp, builtins.hpp/cpp | aliases, stripe identity, global variables, child lifetime, locks, errors | CORE + LANGUAGE |
| Runner/report | ide/runner.cpp | Qt engine/execution_report, Rust process.rs, TS contracts/present/graphs | PROTOCOLS + migration/IPC_CONTRACT |
| Test discovery | CMakeLists, tools/generate_native_tests.py, tests/portable/main.cpp | native test adapters в обеих IDE, CI, count/suites | VERIFICATION + PROTOCOLS |
| Source/workspace | workspace.rs, extra_files.rs, model/studio.ts, ide/documents.py | paths, digest, atomic replace, symlinks, stale UI | STUDIO + PROTOCOLS |
| Notebook/history | history.rs, notebook.ts, NotebookPanel, analytics.py/notebook_format.py | schema, migration, metadata, isolation, export, backup | STUDIO + PROTOCOLS + OPERATIONS |
| Plot Editor | ide/plot_*; features/plot; plot_files.rs | pmplot v1 parity, formula grammar, worker, saves | PLOT_EDITOR_PLAN + STUDIO |
| Scientific rendering | canonical examples/*.pm, matching Rust/TS files | exact grid, fields/stride/sentinel, cancellation, limits, numerical validation | SCIENTIFIC + corresponding mode guide + IPC |
| Build/packaging | CMake, launch.py, scripts, manifests, workflows | supported platforms, fingerprint, staged binaries, release/rollback | OPERATIONS + VERIFICATION + appropriate README |
| New architecture | CORE/STUDIO/PROTOCOLS + actual implementation | upstream/downstream impact, tradeoffs, migration, performance | canonical section + decisions + changelog |

All paths resolved from repo root. Actual names/registrations can change; verify against current tree. Technical docs provide navigation, not authorization to modify listed files.

## 3. Mandatory documentation contract

Every code, configuration, dependency, infrastructure, UI, algorithm, optimization, bugfix, refactor, public contract, behavior or removal change must be accompanied by updated documentation in the **same commit/PR series**. Do not postpone documentation to a later task. Small internal changes may use a concise existing subsection/change log entry; larger changes require a dedicated owner section. No boilerplate duplicate docs and no fictional content.

Minimum record:
- What changed and where: module, file/symbol, command or UI path; old/new behavior.
- Why: problem, requirements, chosen approach and relevant alternatives/trade-offs.
- How it works: architecture/control flow, invariants, algorithms/formulas and complexity where relevant.
- Contract: input/output, types, formats/versions, error/cancel, compatibility, migration/rollback, data/security/limits; mark not applicable where needed.
- How to use and verify: realistic usage/commands/examples; exact actual test/benchmark evidence, SHA/OS/run link; NOT RUN and blocker when unavailable.
- Known risks, residual limitations and future follow-up, distinguish implemented from proposed.
- Update canonical doc links/index, changelog and current task/session evidence. Update only affected overview docs; use cross-links to avoid duplication.

Refactor without user-visible change: record affected internals, preserved invariants, rationale, test evidence; do not claim new behavior. Config/dependency change: document old/new version or setting, prerequisites, build steps, compatibility and rollback. Removal: record removed feature/path/contract and migration or alternative. A documentation-only change does not invent code behavior, must validate links/examples against actual sources. Tiny formatting changes: one concise change note with no semantic change, not a new long spec.

Do not close task as done or mark PR ready solely because code compiles. Documentation is an acceptance requirement. A blocked test does not justify fabricating results; mark as blocked/partial, supply precise next action. A draft can contain incomplete verified evidence only when explicitly flagged.

## 4. Definition of Done (PR review checklist)

- [ ] Scope matches user's authorized task; no unrelated changes.
- [ ] Implementation reviewed against source and compatibility invariants.
- [ ] Affected canonical docs, public contracts, usage/limits and cross-links updated in same diff.
- [ ] Change entry records reason, changed symbols/paths, tradeoffs and actual status.
- [ ] Existing relevant tests run (or NOT RUN with concrete blocker); no fabricated evidence.
- [ ] Performance claim backed by matched outputs and measured baseline/candidate, or explicitly unmeasured.
- [ ] Error/cancel/stale paths, data migrations, permissions and platform differences checked when affected.
- [ ] One prompt/session updated; no duplicate tasks or obsolete TODO state; open risks retained.
- [ ] Relative links and file paths exist; examples checked or labeled illustrative.
- [ ] PR body contains Summary, Docs, Verification, Compatibility/limits and remaining checks. No auto-merge/push without permission.

## 5. Ready-to-use documentation template

~~~markdown
## Feature or change name

Status: IMPLEMENTED / VERIFIED / PARTIAL / FAIL / NOT RUN
Revision / PR: ...
Owner source: path#symbol
Affected contracts and consumers: ...

### Motivation
Observed problem and scope; previous behavior.

### Design and behavior
Flow, algorithms, invariants, data layout and complexity.
Inputs, outputs, errors, resource limits and failure handling.

### Usage / migration
Commands or sample, platform notes, compatibility and rollback.

### Verification
Exact SHA, command/job URL, OS, outcome/counts and benchmark data.
Unrun cases and limitations explicitly marked.

### Open risks
Known issue, evidence, next action, non-goals.
~~~

PR body:
~~~text
Summary: ...
Documentation: [canonical path(s)]
Compatibility / migration: ...
Verification: PASS/FAIL/NOT RUN, command and link
Known limitations / remaining acceptance: ...
~~~

## 6. Rules for scientific / VM changes

Preserve canonical PM computation and distinguish UI coordinate/palette logic from mathematical recurrence. No implicit new types, grammar, arithmetic reassociation/fast-math, short-circuit semantics or shadowing changes. If a change requires them, explicitly scope language migration. Preserve generic wire bounds; no hidden sentinel reinterpretation; verify f64/f32 and exact decimal conversions. Numeric error bounds are estimates unless certified; report uncertainty visibly. Measure performance, do not extrapolate speedup from algorithm counts. Keep both Studio clients functional and default launcher unchanged until separate acceptance.

## 7. After work

Update [technical CHANGELOG](CHANGELOG.md) with one concise new entry, [VERIFICATION](VERIFICATION.md) when evidence changes, and owning docs. Link from existing agent [CHANGELOG](../agent/CHANGELOG.md)/prompt/session, don't duplicate entire report. Record unresolved failures as issues/risks, not hidden in terminal logs. Keep project-memory generated blocks and manual sections intact; use script when available, otherwise small compatible edits. Only publish branch/PR if user authorized; never merge automatically. Next agent should be able to identify source, reason, contract, how to reproduce and what remains without reading conversation history.
