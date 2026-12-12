# Архитектура C++20-ядра

## 1. Границы и компоненты

[Корневой CMake](../../CMakeLists.txt) собирает статическую библиотеку plusminus_core, связывает её с runner и нативными тестами. Threads::Threads — зависимость системного threading. Публичные заголовки находятся в include/plusminus; [Parser.h](../../Parser.h) — legacy forwarding include. Нет отдельного lexer token stream, AST/SSA, JIT, GC или runtime bytecode-file loader.

| Файл | Ответственность / важные входы |
|---|---|
| [compiler.hpp](../../include/plusminus/compiler.hpp) | Compiler, CompileError, позиция в string_view, vector<Command> |
| [compiler.cpp](../../src/compiler/compiler.cpp) | compile, emit, Halt, перевод исключения в source location |
| [scanner.cpp](../../src/compiler/scanner.cpp) | skipWs, checkKeyword, parseIdentifier, parseNumber |
| [statements.cpp](../../src/compiler/statements.cpp) | parseProgram/Block/Statement, функции, ветвления, циклы, assignment, go/sync/lock |
| [expressions.cpp](../../src/compiler/expressions.cpp) | Recursive descent, приоритеты, операнды, postfix factorial |
| [bytecode.hpp](../../include/plusminus/bytecode.hpp) | OpCode, Command — публичное представление инструкций |
| [value.hpp](../../include/plusminus/value.hpp) | Value и shared array |
| [vm.hpp](../../include/plusminus/vm.hpp) | VM, FuncInfo, Frame, PreparedInstruction, состояние/счётчики |
| [vm.cpp](../../src/vm/vm.cpp) | VM::run, prepare, сброс и разрешение символов |
| [executor.cpp](../../src/vm/executor.cpp) | executeThread, operand stack, local frames, dispatch, child groups |
| [math.hpp](../../include/plusminus/math.hpp), [mathlib.cpp](../../src/vm/mathlib.cpp) | Типы/операции, resolve + executeResolved, complex promotion |
| [builtins.hpp](../../src/vm/builtins.hpp), [builtins.cpp](../../src/vm/builtins.cpp) | I/O, arrays, plot/emit, lock stripes, BuiltinContext |
| [plot.hpp](../../include/plusminus/plot.hpp), [raster.hpp](../../include/plusminus/raster.hpp) | Bounded data capture and serialization |
| [api.cpp](../../src/api.cpp), [api.hpp](../../include/plusminus/api.hpp) | C++ convenience wrappers |
| [runner.cpp](../../src/cli/runner.cpp) | CLI JSON adapter, listing, diagnostics and timings |

## 2. Компиляция

Compiler хранит невладеющий string_view: входной буфер должен жить до завершения compile(). parseProgram разбирает верхнеуровневые определения и инструкции, parseExpr вызывает compare/sum/term/factor/operand. Байткод эмитируется непосредственно в порядке postfix. Для if/while/func compiler ставит заглушку Jmp/Jz и заполняет target после разбора тела. Индексное присваивание использует временную последовательность команд индекса, чтобы поставить PushVar перед вычислением индекса. Нет оптимизирующего прохода над IR. Завершающий Halt, явный ноль для return; и fallthrough. compile сбрасывает pos/program, поэтому повторное использование объекта не должно зависеть от прошлого разбора.

CompileError строится из текущего offset; line и column 1-based, подсчёт по символам байтового string_view. Не обещать точный UTF-16 Monaco span или номер runtime строки. Ошибка может указывать позицию обнаружения, не начала ошибочной конструкции. Сложность обычно линейна по исходнику и числу инструкций; вложенный recursive descent, пробные разборы и копирование indexCmds исключают строгую гарантию для любого враждебного ввода. Нет явного лимита глубины парсера.

## 3. Value и память

Value содержит real num, string str/isStr, std::complex<double> z/isCplx и shared_ptr<vector<double>> arr. Это не compact tagged union; поля существуют одновременно. isReal проверяет отсутствие string/complex/array. isArray определяется ненулевым shared_ptr. getNum для complex возвращает real component, getComplex для real создаёт complex(real,0); вызывающая сторона обязана проверить допустимый тип. Обычная копия массива копирует ссылку; resize и записи видны всем алиасам. Аргументы функций перемещаются, где возможно. Нет копирования массива по умолчанию, GC, хранения Value внутри массива или встроенного квотирования всей кучи.

## 4. Подготовка исполнения после PR #32

VM::run очищает output, globals, functions, namedLocks, threads, counters, plot/raster/series. Сначала prepare:
- регистрирует все FuncDef/ProcDef и назначает параметрам ID;
- интернирует имена в symbols_, вычисляет symbol для PushVar/Store;
- связывает Call/GoCall с FuncInfo*, Math Builtin enum/IO признаком;
- заранее создаёт mutex по именам Lock/Unlock;
- определяет parallel_ по наличию любого GoCall в программе (даже недостижимого);
- проверяет допустимость opcode, function entry, jump target, nonnegative argc; выделяет globals_ для указателей на узлы vars.

Подготовка ожидаемо O(B+P), где B — байткод, P — параметры определений, плюс стоимость строк/хеширования. Память O(B+S+P), S — число символов. План строится на каждый run; кеша подготовленных программ нет. Не менять исходный Command[] и внешние номера инструкций: listing, profile, CFG и trace зависят от них.

## 5. Цикл VM и кадры

executeThread создаёт стек Value (reserve 64), deque<Frame>, active array из Value* по ID символа. Каждый Frame хранит locals map, returnIp, stackBase, shadowed (пара ID/предыдущий active pointer). Параметры нового кадра всегда связываются в frame; dynamic read/store работает через active, иначе globals_. Указатели на элементы unordered_map стабильны при rehash, пока элемент не удалён. deque и время жизни кадров сохраняют эти инварианты. Первая запись нового локального имени — hash insertion, обычное чтение/запись — O(1). Прежняя динамическая видимость, включая изменение локала вызывающей функции, намеренно сохраняется.

Call: проверка argc относительно текущего stackBase, direct transfer аргументов в кадр, resize стека до argBase, установка ip в bodyStart. Return: извлечение собственного результата, удаление всех временных значений до stackBase, восстановление active slots в обратном порядке, returnIp, push result. У root/worker return может завершать executeThread. Frame не должен потреблять операнды родителя. Отсутствующие параметры получают zero. У user-defined call нет строгой проверки arity. Builtins имеют свои проверки.

В hot loop для real +,-,*,/,%,<,> используется in-place операция над предпоследним элементом стека. Остальные типы/степень идут через Math. Числовые литералы emplace; нет reassociation или fast-math. Синхронный вызов не строит отдельный args vector; go сохраняет отдельный snapshot. Math ID разрешается до исполнения, но IO dispatch ещё использует имена; это не JIT. Сравнение производительности — только по измерениям.

## 6. Синхронизация и исключения

| Состояние | Защита и время жизни |
|---|---|
| prepared_, functions, namedLocks map | Построены до потоков, затем read-only в исполнении |
| active, frames, operand stack, local opcode counts | Собственные для executeThread |
| vars / globals_ slots | varsMutex при parallel_, без него в программе без GoCall |
| vector<double> payload | 64 private mutex stripes по identity underlying vector; все алиасы одной identity — одна полоса |
| output | outputMutex |
| plot / raster / series | plotMutex; при capture сначала array stripe, затем plotMutex |
| trace | traceSeen atomic, traceMutex, предел 5000 |
| profile | локальные счётчики, атомарное суммирование по окончании |

Array LoadIndex/StoreIndex, len, resize, print и snapshots обязаны использовать одинаковый lockStripe; нельзя защищать индекс и resize разными mutex. Два разных массива могут попасть в одну полосу. Не использовать старый публичный arrayMutex как замену private stripes. Не читать или менять public VM maps из стороннего C++ потока во время run. Legacy threadsMutex/locksMutex сохранены для source compatibility, не являются нынешним механизмом child ownership.

go создаёт OS thread; каждое исполнение владеет своим вектором children и exception_ptr каждого ребёнка. Worker sync ждёт его прямых детей, каждый из которых завершает собственную группу; root sync/exit рекурсивно дожидается дерева. Ошибка worker сохраняется и rethrow в родителе на sync/exit; root ошибка имеет приоритет при своём unwind. Обязательное releaseLocks перед join при завершении/исключении предотвращает ожидание ребёнка на mutex завершившегося родителя. Double-lock/unowned unlock диагностируются, sync с детьми при удержании mutex запрещён. Перекрёстные циклы захвата разных mutex всё ещё могут зависнуть; верхний уровень Studio ограничивает процесс timeout. Никакого thread pool и глобального лимита памяти/числа VM go нет. Не заменять синхронизацию scheduler'ом UI: тайлы Studio — отдельные процессы, не потоки VM.

## 7. Math и builtins

math::resolve возвращает enum Builtin (42 имени). executeResolved использует enum, execute(name,stack,argc) остаётся строковым API. typeError/asReal/asComplex валидируют тип; complex arithmetic используют std::complex. Fast path real обязан быть эквивалентен Math для signed zero, NaN, Inf и порядка вычислений. Положительные fractional array sizes/indices сохраняют усечение; checkedArraySize валидирует до cast. Это пределы контейнера, не бюджет доступной RAM. Не вводить silently новые правила.

Проверки arity Math и IO локальны, стек проверяется относительно base на входе в Call. Снимки emit проверяют главный plot thread (0), один снимок каждого типа; вывод и payload reset на каждый VM::run. clear не очищает raster/series. Сериализация выполняется после завершения workers. См. [протоколы](PROTOCOLS.md).

## 8. C++ embedding API

| Функция | Контракт |
|---|---|
| isExpression(input) | true, если compile завершился без исключения; имя историческое, принимает и программу |
| compileToCommands(input) | Возвращает vector<Command>, CompileError при ошибке |
| evaluate(input) | Новый Compiler/VM, double result |
| runAndGetVars(input) | Новая VM, map<string,double>; исключает массивы/complex, не гарантирует сохранение string payload |
| getArrayVar(input,name) | Новый запуск, копия массива или пустой vector |
| getOutput(input) | Новый запуск, accumulated stdout |
| getPlots(input) | Новый запуск, копия plot events |

Для полного Value, raster/series, counters: напрямую создать Compiler, VM, запустить VM::run, читать поля только после возврата. Ошибки C++ API — исключения, в отличие от JSON-адаптера. Нет стабильной бинарной ABI или persistent VM session; пересобрать потребителей после изменения заголовков. Публичные opcode имена не менять без анализа всех consumers.

~~~cpp
#include "plusminus/api.hpp"
#include <iostream>
int main() {
    std::cout << evaluate("2^3+1") << '\n'; // 9
    std::cout << getOutput("print(2+3);");
}
~~~

## 9. Затраты и дальнейшая работа

B — число инструкций, K — фактически исполненных инструкций, D — глубина вызовов. Базовый dispatch O(K), однако builtins, alloc/copy/resize, hash insertion, thread creation и ожидание могут доминировать. Сложность функции складывается из тела и этих затрат; не делать blanket O(1) утверждений о всех операциях VM. Профиль count не равно elapsed cost. [Core VM optimization](../CORE_VM_OPTIMIZATION.md) — описание #32 и сравнение baseline/candidate. Кандидаты на развитие: reuse prepared plan, уменьшение размера Value/frame, verified bytecode optimizer, superinstructions, work scheduler, static analysis, sanitizer coverage. Не считать их реализованными.
