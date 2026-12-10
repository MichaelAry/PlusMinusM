# Справочник байткода

Источники: [bytecode.hpp](../../include/plusminus/bytecode.hpp), [expressions](../../src/compiler/expressions.cpp), [statements](../../src/compiler/statements.cpp), [executor](../../src/vm/executor.cpp), [runner listing](../../ide/runner.cpp).

## Формат

Command содержит op, num (default 0), name, str, isStr, argc, target (default -1), params. Порядок enum стабилен для текущего набора из 28 opcodes. Это C++ структура в памяти, не сериализованный бинарный ABI. Runner выводит текст: индекс, opcode, name, литерал, argc=..., -> target, параметры. CFG читает этот листинг; компиляция не выдаёт AST. ip — индекс команды, не offset в исходном коде.

Обозначения: S — предыдущий стек текущего кадра, A/B — Value, i — числовой индекс, n — аргументы/размер. Верх стека справа. Ошибка прерывает исполнение, таблица описывает нормальный случай.

| Opcode | Поля | Эффект / переход |
|---|---|---|
| PushConst | num или isStr+str | S -> S,value |
| PushVar | name | S -> S,value; active local/global/0 |
| Store | name | S,v -> S; dynamic assignment |
| MakeArray | argc | S,v1..vn -> S,array; real elements |
| MakeArraySized | — | S,n -> S,array of zeros |
| LoadIndex | — | S,array,i -> S,value |
| StoreIndex | — | S,array,i,v -> S |
| Add | — | S,a,b -> S,a+b |
| Sub | — | S,a,b -> S,a-b |
| Mul | — | S,a,b -> S,a*b |
| Div | — | S,a,b -> S,a/b |
| Mod | — | S,a,b -> S,fmod(a,b) |
| Pow | — | S,a,b -> S,pow(a,b) |
| Less | — | S,a,b -> S,0/1 |
| Greater | — | S,a,b -> S,0/1 |
| And | — | S,a,b -> S,0/1; eager, no jump |
| Call | name,argc | S,args -> S,result; built-in or function frame |
| FuncDef | name,params,target | Metadata (pre-scan), no direct stack effect |
| ProcDef | name,params,target | Same VM behavior as FuncDef |
| Return | — | Restore callee base and previous bindings; push result in caller, or finish execution |
| GoCall | name,argc | S,args -> S; create child for existing user function |
| Sync | — | Stack unchanged; await child group, propagate errors |
| Lock | name | Stack unchanged; acquire named mutex |
| Unlock | name | Stack unchanged; release owned named mutex |
| Jmp | target | ip = target |
| Jz | target | S,c -> S; if !truthy(c), ip=target, else next |
| Pop | — | S,v -> S |
| Halt | — | Finish execution; result top/current base or zero; join children |

## Examples of emitted instructions

Source: 1+2*3 (without trailing semicolon).
~~~text
0 PushConst 1
1 PushConst 2
2 PushConst 3
3 Mul
4 Add
5 Halt
~~~
Final value: 7. With ; before end, Pop precedes Halt and result is zero unless other values remain.

Source: func f(x){return x+1;} f(2)
~~~text
0 FuncDef f -> 2 x
1 Jmp -> 8
2 PushVar x
3 PushConst 1
4 Add
5 Return
6 PushConst 0
7 Return
8 PushConst 2
9 Call f argc=1
10 Halt
~~~
The implicit zero-return path is emitted even when explicit return makes it unreachable. Ordinary instruction numbers reflect compiler output, not the prepared plan. Do not treat the number of static instructions as the actual executed count.

## Verification obligations for bytecode changes

1. Preserve stack effects, evaluation order, dynamic scope, types and target addressing.
2. VM::prepare validates opcode, nonnegative argument counts, jump target 0..size, function entry within program. Runtime checks operand stack relative to frame base. It is not a full data-flow verifier; it does not prove all branch stacks or valid return paths.
3. New or renamed opcode affects enum/OpcodeCount, compiler, executor switch, runner opcode() and listing, Qt flow_analysis/highlighting/language navigation, Studio 5 model/graphs and editor diagnostics/completion, profile/trace output, tests and docs. Review all affected consumers rather than assume only C++ matters.
4. Optimizer must preserve source-observable behavior including side effects, eager &&, exceptions, NaN/Inf/signed zero, shared array aliasing and concurrency. Keep debug mapping if instruction addresses change. Do not insert hidden semantics into listing.
5. No optimization pass, superinstruction set, AST IR or bytecode binary format currently implemented. PreparedInstruction is execution metadata, not a second language.

## Profiling and trace

Profile counts every dispatched opcode per execution; after termination local counts merge into VM atomics. Counters are not live UI. Trace records ip/opcode/thread/stack_depth before dispatch, max 5000 events across VM; trace_truncated means observations exceeded cap. Worker interleaving is nondeterministic. Separate plot and trace ID counters may assign different worker ordinals. Runner returns full listing after compilation, even in runtime error; current runtime failure path preserves output/plot but does not publish full dynamic counts/trace. A trace is post-execution replay, not a debugger. See [protocol reference](PROTOCOLS.md).
