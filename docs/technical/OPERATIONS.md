# Сборка, эксплуатация и диагностика

## 1. Предварительные требования

Работать из полного checkout. CMake >=3.16, компилятор C++20, системные потоки, Python 3 (регистрация нативных тестов). На Windows использовать MSVC/CMake, на Linux GCC/Clang, на macOS Apple tools. Не использовать legacy UnitTest1.vcxproj как актуальный build: он не содержит все современные C++-исходники. Studio 5 требует Node.js 24 LTS (поддерживаемая версия Node 22 должна быть >=22.12 для Vite), npm, stable Rust/Cargo, Python, CMake, toolchain и native webview deps. Windows WebView2; Linux WebKitGTK 4.1 + OpenSSL dev и системные зависимости; Intel macOS в CI. Проверяйте версии в manifests/launchers, не подменяйте текущие lockfiles произвольными версиями.

## 2. Минимальная сборка языка

Из корня:

~~~sh
cmake -S . -B build/native -DCMAKE_BUILD_TYPE=Release
cmake --build build/native --config Release --parallel 2
ctest --test-dir build/native -C Release --output-on-failure
./build/native/plusminus_runner run < examples/mandelbrot.pm
./build/native/plusminus_native_tests --list
./build/native/plusminus_native_tests --suite full
~~~

Для Windows multi-config executable в build/native/Release/*.exe. PowerShell не использовать shell '<' как в Unix; подать source через pipeline, например:

~~~powershell
Get-Content -Raw examples/mandelbrot.pm | .\build\native\Release\plusminus_runner.exe run
.\build\native\Release\plusminus_native_tests.exe --list
~~~

CMake produces plusminus_core, plusminus_runner, optional smoke and native_tests if testing enabled and Python found. Без Python native registration/runner smoke не гарантируются; проверять список CTest, а не только exit code. Для performance измерений Release и одинаковые compiler flags. Отдельная папка сборки на каждую ревизию/генератор/ОС; не смешивать MSVC и GCC build caches.

## 3. Выбор точки входа

На Windows и Linux стандартные Start-PlusMinus.cmd и Start-PlusMinus.sh передают аргументы загрузчикам Studio 5. На macOS Start-PlusMinus.command собирает sidecar-процессы, готовит npm-зависимости из lock-файла и запускает Tauri. На macOS зависимости устанавливаются заранее. Если кэш CMake под Windows содержит другой корень или генератор, загрузчик выбирает соседний каталог с хешем корня и генератора. После обновления исходного дерева перестейджите sidecar-процессы для нового отпечатка. Studio 5 сохраняет чтение предыдущих версий истории и пользовательских тестов.

## 4. Studio 5

[Руководство](../../apps/studio/README.md), [Stage 3](../migration/STAGE3_WINDOWS_LINUX.md). Source launcher:
- Windows Start-PlusMinus-Studio5.cmd -Check / -NoInstall.
- Linux bash ./Start-PlusMinus-Studio5.sh --check / --no-install.
Check ничего не устанавливает; no-install пропускает system prerequisites, но может выполнить npm install для checkout. Bootstrap может использовать сеть, winget/apt/dnf/pacman/rustup; агент не устанавливает без разрешения. Linux нужен DISPLAY или WAYLAND_DISPLAY. Автоматический launcher может выбрать свободный loopback port при занятом 1420; прямой Vite dev использует 127.0.0.1:1420 strict.

~~~sh
cmake -S . -B build/studio5 -DCMAKE_BUILD_TYPE=Release
cmake --build build/studio5 --config Release --parallel 2
ctest --test-dir build/studio5 -C Release --output-on-failure
node scripts/stage-native.mjs --build-dir build/studio5
cd apps/studio
npm install
npm run tauri dev
~~~

При изменении native source повторить CMake + staging; [stage-native.mjs](../../scripts/stage-native.mjs) копирует sidecars в src-tauri/binaries и пишет source fingerprint. При packaged запуске executable разрешается из доверенных путей. Прямой UI dev без Tauri не доказывает IPC.

Из apps/studio:

~~~sh
npm run test
npm run typecheck
npm run lint:types
npm run build:ui
cargo check --all-targets --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
cargo clippy --all-targets --manifest-path src-tauri/Cargo.toml
npm run tauri build
~~~

[Studio 5 workflow](../../.github/workflows/studio5.yml) собирает Windows/Linux/Intel macOS x64; Windows MSI, Linux deb имеют отдельные smoke; реальные desktop interactions/rollback — [cutover checklist](../migration/PRE_CUTOVER_VERIFICATION.md). Не переключать default launcher из-за зелёного CI без приёмки.

## 4.1. Optional Chaos visual demo (source launchers)

Effects off until explicitly approved at each launch. A confirmation window is offered by default. Windows 10/11 and Linux desktop with Tk/X11 (GNOME Wayland requires XWayland). No new required dependency; if Tk/display is unavailable the demo is skipped. On Ubuntu install `python3-tk` separately only if desired. From the checkout, use:

~~~sh
python3 scripts/chaos_launcher.py --enable
python3 scripts/chaos_launcher.py --status
python3 scripts/chaos_launcher.py --disable
~~~

On Windows use `py -3` instead of `python3`. The companion process offers Launch Chaos or No, continue Studio at each normal source launch. Closing, Esc or 30 seconds without an answer declines. Studio does not wait for the answer. --disable suppresses the confirmation for the current account and checkout; --enable restores it but never grants consent. The local suppression flag under ~/.plusminus/chaos is not tracked by Git; any old enabled flag is ignored. Both Studio 5 source bootstraps start an independent optional Python process after normal prerequisites/build; no effects during check/build-only/test/safe-mode, CI, or packaged/direct Tauri starts. macOS is not enabled. The demo creates exactly 50 small Tk Toplevel windows plus the existing control window. It prepares them withdrawn, then requests mapping in a single event-loop turn. The OS window manager controls actual placement and timing. Colors change gradually; no always-on-top, focus forcing, or fullscreen. Esc or closing any demo window ends the entire process; all windows close automatically after 15 seconds. The sound button uses the normal system bell only on request. The 3 GB indicator is explicitly simulated: no bulk disk write, volume modification, or rapid flashes. An OS advisory lock prevents duplicate demos. Disable stops future demos and a running demo checks the flag on its next frame. The only persistent files are the tiny consent/lock files. Failure is non-fatal for Studio.

Verification: NOT RUN on Windows 10/11 or Ubuntu GNOME. Manual acceptance: each default source launch offers confirmation without blocking Studio; decline, close or wait 30 seconds and verify no effects; approve and verify 50 independent demo windows appear and Esc or closing any window closes all of them; check/CI/safe mode skip it; disable suppresses confirmation, enable restores it. Run existing launcher tests with `python3 -m unittest discover -s tools -p 'test_launcher.py'`.

## 5. Диагностический маршрут

| Симптом | Проверить сначала | Не делать |
|---|---|---|
| compile error | Запустить exact .pm через runner compile, diagnostic position; scanner/statement/expression | Не считать Monaco подсветку компилятором |
| runtime error | Тот же runner run/profile; output,error, source, входные параметры | Не маскировать ошибку transport exception |
| Runner отсутствует/stale | CMake path, source fingerprint, stage-native, rebuild | Не копировать старый бинарник поверх нового manifest |
| Тесты не найдены | Python при CMake configure, native_tests --list, executable path | Не выдавать discovery за исполнение |
| Studio 5 Tauri command error | native.ts DTO, lib.rs registration, Rust validation, request job ID | Не добавлять shell capability |
| Пустой output | ok/result/metrics отдельно; print vs expression | Не трактовать "0" как отсутствие |
| Render пустой/частичный | job ID, coverage, payload stride/geometry, terminal status, cap/timeout | Не отображать неполный frame как успешный |
| Cancel не завершает работу | registry status, process_tree, child termination и stale callbacks | Не обещать гарантированную OS sandbox |
| История не записалась | history_error, DB schema и permissions | Не удалять старую БД |
| Устаревший результат | source snapshot, generation, cancellation and job ID | Не подменять актуальный документ результатом старого |
| Производительность | Release vs Release, profile separately, benchmark output equality | Не сравнивать debug и release или VM sum и wall |

## 7. Данные и recovery

Перед schema migration: остановить записывающее приложение, сделать согласованный SQLite backup через SQLite API (учесть WAL), записать source hash, row counts, integrity_check; тестировать на disposable HOME. Studio 4 и 5 хранят отдельные DB; не заменять одну другой. Пользовательские source/plots/notebooks не трогать вне явной задачи. Save конфликт решать reopen/Save As, не игнорировать expected digest. C++ source edits в Language Lab имеют backups; rebuild invalidate stale native state.

## 8. Безопасность и release discipline

Runner исполняется с привилегиями пользователя, не изолирует OS. Rust ограничивает request/path/response/timeout, не гарантирует остановку любых вредоносных потоков или квоту памяти внутри C++. Untrusted source запускать в внешней песочнице. Не расширять capabilities без threat analysis, не хранить credentials/private absolute paths в документации. Package only when applicable tests and manual acceptance completed; record SHA, OS/arch, compiler/tool versions, artifact names, test run evidence, known issues and rollback. Не считать номер версии или факт merge доказательством выполнения acceptance.

### Перенос проекта на Linux

Start-PlusMinus-Studio5.sh сверяет CMAKE_HOME_DIRECTORY в build/studio5-auto-linux/CMakeCache.txt с текущим корнем. При несовпадении использует соседний каталог с первыми 12 символами SHA-256 пути. Старый кэш остаётся на диске. Проверка зависимостей через `bash Start-PlusMinus-Studio5.sh --check` не запускает сборку. Для проверки всей цепочки используйте `bash Start-PlusMinus-Studio5.sh --no-install` при установленных зависимостях.

В apps/studio/src-tauri/Cargo.toml настольная сборка создаёт rlib для src/main.rs. Убраны дополнительные выходы staticlib и cdylib, которые не используются настольным бинарником. Отдельные .a, .so или .dll библиотеки для внешней линковки больше не создаются по умолчанию. Старые артефакты Cargo могут остаться на диске.
