# Вычислительные модули: Mandelbrot, Julia, dynamics и Deep Zoom

## 1. Принцип разделения ответственности

Каноническая математика исследовательских режимов находится в examples/*.pm. C++ VM выполняет универсальный байткод и захватывает generic raster/series. Rust формирует проверенные параметры, планирует процессы, валидирует и транспортирует данные; React управляет камерой, визуализирует сохранённые числовые поля, рассчитывает LUT/цвета/навигацию. Не переносить recurrence в Rust/TS или добавлять hardcoded fractal builtin без отдельного архитектурного решения. TypeScript BigInt Deep Zoom применяется для точных координат навигации, а не орбит. Rust сравнивает координаты для cache keys и проверяет результаты; это не замена PM-математики.

## 2. Карта режимов и файлов

| Режим | PM kernel | Rust | Frontend | Спецификация |
|---|---|---|---|---|
| Vector legacy | [mandelbrot.pm](../../examples/mandelbrot.pm) | normal runner | plot display | [Plot protocol](../PLOT_PROTOCOL.md) |
| Explorer + Performance | [mandelbrot_interactive.pm](../../examples/mandelbrot_interactive.pm) | mandelbrot.rs, mandelbrot_tiles.rs | MandelbrotPanel, OrbitPanel, PerformancePanel, tileJobs, raster, viewport | [Explorer](../MANDELBROT_EXPLORER.md), [Performance](../HIGH_PERFORMANCE_MANDELBROT.md) |
| Advanced | [mandelbrot_advanced.pm](../../examples/mandelbrot_advanced.pm) | mandelbrot_advanced.rs | AdvancedRenderingPanel, advancedColors, advancedSurface, advancedJobs | [Advanced](../ADVANCED_MANDELBROT_RENDERING.md) |
| Dynamics | [complex_dynamics_research.pm](../../examples/complex_dynamics_research.pm) | complex_dynamics.rs | ResearchLab, ResearchPlots, researchData, researchJobs | [Research](../COMPLEX_DYNAMICS_RESEARCH_LAB.md) |
| Deep | [mandelbrot_deep_zoom.pm](../../examples/mandelbrot_deep_zoom.pm) | deep_zoom.rs | DeepZoomPanel, deepDecimal, deepData, deepJobs | [Deep Zoom](../DEEP_ZOOM_ENGINE.md) |

Rust path [src-tauri/src](../../apps/studio/src-tauri/src/); frontend [features/mandelbrot](../../apps/studio/src/features/mandelbrot/); [API definitions](../../apps/studio/src/api/). All modes available as code in Studio 5; no claim of installed GUI acceptance. Legacy vector example remains usable in Studio 4. Open Mandelbrot Explorer via command palette/activity rail, then Performance/Advanced rendering/Research lab/Deep zoom.

## 3. Shared numerical conventions

Quadratic recurrence z0=0, z(n+1)=z(n)^2+c. Real components zr' = zr²-zi²+cr; zi'=2*zr*zi+ci, using old zr. First strict squared norm >4 is escape; escape iteration 0 means no observed escape within finite budget, not membership proof. Julia varies initial z0 at fixed c, its encoding deliberately differs (see below). Pixel centers: re = centerRe+(x+0.5-W/2)*scale; im = centerIm-(y+0.5-H/2)*scale. Equal scale both axes. W/H/scale/iteration budget part of result identity. Coordinate rounding can change near-boundary outcomes, so do not equate approximate equality with identical sample grid.

## 4. Explorer and performance engine (#27, #28)

Base raster presets 240×180, 480×360, 840×630, 32..1024 iterations. Orbit contains every iterate, stride 5: n,re,im,modulus,escaped; no raster shortcuts. Separate job lanes; wheel zoom anchored at cursor, pan, reset, palette, playback, selected c. Main high-performance render uses isolated tile processes; mode 3 returns stride 5 per pixel (escape,zr,zi,class,iterations_this_pass). Class 0 unresolved, 1 escaped, 2 conservative analytic interior, 3 exact machine cycle. Tiles 16..40, 1..8 workers constrained by host cap, shared slots.

Algorithm: cached squares, cardioid q(q+x)<y²/4 with x=cr-1/4,q=x²+y², period-2 disk (cr+1)²+ci²<1/16 with 1e-14 margin; exact Brent cycle (machine equality, not mathematical proof). For centerIm=0 mirror conjugate rows; no symmetry for off-axis center. Focus-prioritized queue, optional cold preview 120×90/32; old reprojection visual only. Adaptive budget is heuristic. No approximate block fill.

Bounded LRU 32 MiB accounted states/keys (not total process RSS). Cache keys exact f64 coordinate axes, flags, iteration limit. Exact reuse bypasses runner, continuation only from lower compatible state, preserve escaped/analytic/cyclic classes, unresolved continue from old z. Brent checkpoint restarts; classification time may differ, escape map should match. Clear increments epoch and prevents stale writes. Tiny nonrepresentable decimal literals/oversize source -> fresh tile. Tile event mandelbrot-tile-v1 and final replay; consumer validates no overlap/holes/replay mismatch. Diagnostic layers escape/class/work/cache/worker/time; iteration savings not measured speedup.

## 5. Advanced scientific coloring (#29)

Separate kernel returns 5 fields per sample: escape, continuous n+1-log(log(|z|))/log(2), log exterior distance in pixel units, orbit-trap minimum, period hint. d0=0,d'=2zd+1; distance estimate |z|log|z|/|d|, scaled derivative to reduce overflow. Trap point/circle/cross excludes z0. Period exact machine repeat or analytic period-1/2 hint, not proof. Six coloring modes (discrete/smooth/distance/trap/period/relief). Relief uses finite differences of log distance, not physical surface. Gradient editor, phase/gamma/cycles etc. Recolor only, no runner.

True 1/4/9/16 samples per pixel on global regular lattice. Shade independently then linear RGB average, not average iteration values. Budget 2.1M total samples, width/height <=4096, 32..1024 iterations. 1080p only 1× AA. Tiles sample side floor(40/s)*s for full groups, <=8000 numbers. Ordered Channel tile f32-le Base64 stride 5; arithmetic PM binary64, display fields f32; final stats (not whole image replay). Palette changes local, trap geometry change recomputes. Separate from scalar continuation cache. PNG native save dialog only complete result. Not guaranteed real-time 1080p.

## 6. Complex Dynamics Research Lab (#30)

| Experiment | Algorithm and interpretation | Limits |
|---|---|---|
| Orbit | z(n+1)=z²+c; custom z0, parameter sensitivity d'=2zd+1, shifted finite-time mean log|2z(k)| k=1..n, lag p residual | 1..512 iter; lag 1..64 |
| Julia | Fixed c, vary z0, one/two same-grid planes, strict bailout max(2,|c|) | 480×360 per plane, 16..512 iter |
| Bifurcation | x'=x²+c, x0=0, burn-in and retained tail/mean log|2x| | c in [-2,.25], 2..512 columns, burn 1..2048, keep 1..128 |
| Cycle | Damped Newton f_c^p(z)-z=0 at fixed c | period 1..32, up to 64 steps |
| Component center | Damped Newton f_c^p(0)=0 for c | same bounds |

Orbit stride 10: n,re,im,modulus,arg,step,log sensitivity,finite-time lambda,lag residual,escape. log-zero/unavailable sentinel -1000000; lag unavailable -1. Julia encodes n+1 for escape at n (initial escape=1), 0 unresolved; do not reuse Mandelbrot n convention. Bifurcation stride 4 c,x,valid,finite-time lambda. Newton stride 12 status,root re/im,residual,derivative re/im,multiplier re/im/mod,candidate period,accepted steps,stability. Residual <1e-12 convergence test; candidate divisor residual <1e-8, multiplier near-neutral tolerance 1e-8. Lower period detected, failure reported. These are local numerical candidates, not certified primitive period or comprehensive component enumeration. Positive finite-time mean does not prove chaos.

Synchronized graphs, playback, table, Julia pixel -> orbit, real bifurcation -> c, selected orbit -> cycle seed, center -> Mandelbrot viewport. Shared slots, Channel progress, final bounded sorted parts. Julia drawn after complete experiment, not progressive tiles. CSV for orbit/bifurcation/Newton numeric rows; original sentinels retained. See [research guide](../COMPLEX_DYNAMICS_RESEARCH_LAB.md) for precise formulas.

## 7. Deep Zoom Engine (#31)

Bounded fixed-point sign + base 10000 little-endian limbs, 32/64/96/128 fractional decimal places. One integer limb. Multiplication schoolbook O(L²), add O(L); normalize carries, truncate toward zero. Exact decimal input (including exponent notation in host) decoded to integer limbs. At least 12 decimal guard orders; per-pixel scale 1e-100..0.01; center components [-4,4]. No unlimited arbitrary precision. Importing ordinary explorer coordinates cannot restore lost digits. Use exact strings/BigInt navigation and identical sample rounding.

Reference Z computed in PM; offset dc separately converted to double; perturbation delta'=2Z delta+delta²+dc. Quadratic prefix delta≈a dc+b dc², a'=2Za+1,b'=2Zb+a², up to 16 iter; per-tile worst-offset envelope. Two-step BLA A=4 Z(n+1)Z(n), B=2Z(n+1)+1; delta(n+2)≈A delta(n)+B dc. Check intermediate and terminal magnitude envelopes/nonlinear remainder. Shared or tile-local reference; optional fallback to direct fixed-point, compare squared-norm gap before double conversion. Error propagation estimates, not outward-rounded intervals; uncertainty red, not falsely black. Verification compares direct and accelerated count at same precision, known differences marked uncertain; not proof. No hierarchical BLA, arbitrary-order series, automatic glitch-repair hierarchy, certified intervals.

Limits: 160×120 (19200), direct/verify <=1200 pixels, 16..1024 iterations, 1..8 workers. Shared reference stride 4 (n,re,im,error); tile stride 6 (escape,method,explicit steps,series skips,BLA advances,log10 error). Method 0 perturbation,1 fallback,2 direct,3 uncertain. Progress Channel then authoritative replay; coverage/replay validation, palette/diagnostic layers and PNG export. Timeouts possible; do not equate supported decimal scale with useful interactive rendering. See [deep guide](../DEEP_ZOOM_ENGINE.md).

## 8. Testing and changes

Each scientific mode has an existing real-runner smoke suite (see [verification](VERIFICATION.md)), independent oracle tests, Rust validation and TS model tests as applicable. Preserve original PM source/meaning, strict escape, global pixel centers, stride/version, sentinels and explicit uncertainty. Test cold/continued maps, odd/even shape and conjugacy, tile seam, malformed payload, cancellation, stale updates, no recomputation on style changes; only modify/add automated tests with authorization under AGENTS.md. Measure wall, VM sum, compile, transport, paint separately. Multi-process VM sum may exceed wall. When changing algorithms document formula, approximation domain, computational complexity/bounds, failure/fallback, wire changes, benchmark and current evidence. Scientific validity is not demonstrated solely by screenshot or UI success.

### Continuous / extended Deep Zoom
Studio 5 adds a completion-driven center-locked sequence and resource-driven Adaptive decimal precision. The extended path (>128) uses single-pixel native tiles and direct PM limb arithmetic with a fixed-point error envelope instead of binary64 perturbation; existing legacy precision modes remain bounded at 1e-100. See [Deep Zoom](../DEEP_ZOOM_ENGINE.md#continuous-zoom-and-extended-precision-studio-5) for limits and acceptance.

Adaptive no longer has a fixed 4096-digit ceiling; continuous zoom raises the finite iteration budget with decimal depth, uses extended direct arithmetic above 1024 iterations and reserves precision for error growth. Internal compact series execution has no fixed deadline; worker count uses host parallelism. See [Deep Zoom](../DEEP_ZOOM_ENGINE.md#resource-driven-follow-up-2026-12-12) for remaining machine and frame limits.
