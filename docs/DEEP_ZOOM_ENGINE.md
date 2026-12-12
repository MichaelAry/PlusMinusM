# Deep Zoom Engine — Studio 5

Follow-up to #27–#30. Open **Mandelbrot Explorer → Deep zoom**. The previous performance, advanced rendering and research lab remain unchanged. Legacy rendering is bounded; Adaptive zoom is resource-driven and intentionally experimental until CI and manual desktop acceptance. No claim of production fractal-renderer latency or literal infinite precision.

## Numerical model

All fixed-point limb arithmetic, coordinate grid evaluation, Mandelbrot iteration, reference orbit, perturbation, series expansion, BLA, and error estimates are implemented in [examples/mandelbrot_deep_zoom.pm](../examples/mandelbrot_deep_zoom.pm), executed by the existing PlusMinus VM. No external bignum library, new native mathematical built-in or change to generic VM semantics. Rust parses decimal strings into exact integer digits, bounds requests, schedules native processes, validates series, and compares finite escape counts when verification is enabled. TypeScript uses BigInt only for exact decimal navigation and maps returned values to colors.

Fixed-point representation: sign (±1), little-endian magnitude in base 10000, f fractional limbs and one integer limb. Legacy supported decimal places: 32, 64, 96, 128 (f = 8, 16, 24, 32). Limb operations use exactly representable small binary64 integers; each schoolbook multiplication normalizes carries before discarding fractional low limbs. Add/subtract magnitude and signed multiplication truncate toward zero at the fixed precision. A half-pixel offset can truncate by at most one fixed-point unit q=10^(-precision). Center and scale literals are not silently rounded: reject nonzero digits beyond the chosen precision. A guard of at least 12 decimal orders between q and pixel scale is mandatory. The integer limb is sufficient for the bounded coordinate/first-escape domain. Precision is finite per frame; Adaptive requests a dynamically sized limb array.

Center components are in [-4,4], legacy pixel scale 1e-100 through 0.01 inclusive. Decimal or scientific notation accepted. Adaptive accepts dynamically sized decimal strings within machine representation and available memory. Legacy Auto selects the least supported precision satisfying the exact coordinates and scale. The displayed scale is per output pixel; horizontal span is width times scale. The ordinary Explorer can only supply the float64 precision it already has; importing its coordinates or selecting a very small scale does not magically recover missing center digits.

## Direct reference mode

For c fixed at the actual sample coordinate, iterate z0=0, z(n+1)=z(n)^2+c using the limb routines. Cached real/imaginary squares reduce arithmetic. The squared-norm difference from 4 is formed in fixed point before converting that *difference* to double. This avoids subtracting two rounded binary64 values near radius two.

An accumulated error estimate E is advanced as E'=(2|z|+E)E+16q, with conservative allowances for truncation and sampled-coordinate quantization. Compare the squared-norm gap against a propagated guard. If the threshold is ambiguous or error exceeds the configured bound, classify as uncertain rather than reporting escape or membership. Even exactly radius-two finite samples can be uncertain in this mode. This is deliberate; no interval-certified enclosure is claimed.

## Reference orbit and perturbation

The shared reference orbit is computed in fixed point once per frame at the exact center. Retain (n, rounded Re(Z), rounded Im(Z), estimated fixed-point error) and stop at first escape, uncertainty or iteration limit. For each pixel c=C+dc, use

delta(n+1)=2 Z(n) delta(n)+delta(n)^2+dc.

The offset dc is formed from exact fixed-point pixel geometry and converted to double separately, not by subtracting two rounded center coordinates. The combined orbit Z+delta is evaluated with an error margin accounting for reference truncation, conversion and perturbation arithmetic. If the available reference is exhausted, a threshold crossing cannot be resolved, or the estimated error grows beyond tolerance, recompute the point directly with the fixed-point kernel. If direct computation cannot resolve it, preserve a red uncertain pixel. No numerical interior proof from a finite iteration budget.

Optional **Tile-local reference (rebase)** builds a fresh high-precision reference at a tile's center sample and forms the relative offsets by exact fixed-point subtraction. This is a selectable spatial rebasing strategy, not an automatic multi-reference glitch-repair hierarchy. It costs extra high-precision work and can improve some views, worsen others. Both modes use the same global coordinate grid.

## Series approximation

Use a second-order Taylor approximation delta(n) ≈ a(n)dc+b(n)dc², initially zero:

a(n+1)=2Z(n)a(n)+1
b(n+1)=2Z(n)b(n)+a(n)².

Precompute up to 16 prefix iterations once per tile. Choose a safe prefix using the worst offset magnitude across the viewport (or a conservative tile-local radius), coefficient norms, reference error, and an estimated omitted cubic/higher-order remainder. For each accepted prefix step the bound on intermediate magnitude must stay below 2. A per-pixel evaluation then uses one quadratic polynomial. Reject the remaining prefix when the envelope or error estimate fails. This is a limited quadratic series, not an arbitrary-order Taylor/series engine.

## Bivariate linear approximation (BLA)

For two consecutive perturbation steps, the linear part is

delta(n+2) ≈ A delta(n)+B dc,
A=4 Z(n+1) Z(n), B=2 Z(n+1)+1.

The coefficients are precomputed from the reference. For each attempt estimate the nonlinear remainder using an upper envelope for the intermediate perturbation and propagation of input error. Check both the intermediate and final magnitude envelopes against the escape radius and require a small error estimate. Otherwise use the full one-step perturbation recurrence. No skipped threshold crossings are knowingly accepted. This is a two-step BLA implementation; hierarchical/dyadic multi-step BLA and arbitrary-order series are future optimizations, not included. Bounds are guarded floating-point estimates, not outward-rounded interval certificates. User can disable either optimization to compare the same view.

## Controls and transport

- Exact decimal center and pixel scale; automatic/manual precision, editable dimensions, 16–1024 iterations, up to 8 workers subject to available OS worker cap.
- Maximum 160×120 (19,200 pixels). Direct and full differential verification are limited to 1,200 pixels, with 4×4 tiles; ordinary perturbation uses ≤12×12 tiles. Direct and verify are mutually exclusive. Expensive fallback or reference jobs can time out at the existing per-process limit. The bounded image is deliberately smaller than the normal rendering mode.
- Exact BigInt wheel zoom (factor two, anchored at the selected sample), whole-pixel drag pan, exact selected sample display, use sample as center; no float64 conversion of center/scale. Half-pixel quantization follows the same integer truncation rule as PM.
- Shared reference or tile-local reference, independent series/BLA switches, direct reference preset, optional all-pixel differential verification.
- Palette and five diagnostic layers (escape-time, method, log error estimate, series advances, BLA advances) recolor existing buffers without runner. Uncertain pixels remain red in every layer. Complete PNG export through the existing native dialog. Read-only canonical PM source in Monaco.
- Native generic emit_series stride 4 for shared reference, stride 6 for tile rows: escape iteration (0 unresolved/uncertain), method (0 perturbation, 1 direct fallback, 2 direct, 3 uncertain), explicit recurrence steps, prefix advances, BLA advances, log10 estimated error. Stride and values remain under the existing 8192 limit. Source ≤1 MiB, runner output ≤8 MiB; shared reference is passed as finite ordinary decimal literals. No generic permissions added.
- Parent TaskRegistry and shared semaphore manage cancellable isolated runner processes. Ordered Channel progress carries tiles; final bounded replay is authoritative. UI rejects overlapping, malformed, missing or inconsistent tiles and stale generations.
- Verification independently runs the direct fixed-point kernel for each tile; known disagreements become uncertain/red, with mismatch and indeterminate counters. Agreement is agreement of two finite computations at the same precision, not a proof of correctness. A direct run and verification time are included in VM/wall totals. Explicit steps/skip counters do not include reference/verification work and do not claim measured speedups.

## Validation

Native tests compare limb addition/multiplication/offset with Python Decimal, verify both series/BLA toggles actually advance iterations in bounded examples, local reference, tile boundaries, first escape, and two samples around c=-2 at scale 1e-30 and 1e-100. Those samples have the same binary64 coordinate but the independent 300-digit oracle predicts different escape counts. The test requires the two fixed-point results to differ and treats an ambiguous exact boundary explicitly. Rust tests check exact decimal decoding, scale guard and tile coverage; TS tests check 128-place navigation, sample identity, budget, diagnostic fields and uncertain coloring.

From repo root:
```sh
cmake -S . -B build/studio5 -DCMAKE_BUILD_TYPE=Release
cmake --build build/studio5 --config Release --parallel 2
ctest --test-dir build/studio5 -C Release --output-on-failure
python3 tools/smoke_mandelbrot_deep_zoom.py build/studio5/plusminus_runner --report mandelbrot-deep-zoom-benchmark.json
node scripts/stage-native.mjs --build-dir build/studio5
cd apps/studio
npm run test
npm run typecheck
npm run lint:types
npm run build:ui
cargo check --all-targets --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri build
```
For multi-config Windows use build/studio5/Release/plusminus_runner.exe. The independent Linux benchmark job runs the deep zoom test and uploads small real-runner timing/counter records alongside prior Mandelbrot artifacts. They are correctness-case timings, not a representative GUI performance benchmark. Full CI and manual desktop verification are required before merge. Check rendering, exact sample navigation, switching methods/layers, cancellation, full verification, boundary presets, PNG and returning to earlier modes.

## Explicit non-scope

No literal infinite precision, certified interval arithmetic, arbitrary-order series, hierarchical multi-step BLA, automatic multi-reference glitch repair, GPU/JIT, or claimed interactive 1080p deep zoom. No general VM rewrite. Further work should measure actual VM bottlenecks before optimizing native generic limb operations.

## Continuous zoom and extended precision (Studio 5)

**Continuous zoom** starts from the current input fields (default 40×30), locks the exact decimal center, and halves the pixel scale after each successfully completed native frame. One frame is in flight; no unbounded queue or frame history. The previous complete raster is temporarily enlarged under arriving tiles, not exported as a new calculation. Pause stops scheduling but lets the current frame finish; Cancel stops both; manual render, pan or wheel interrupts the sequence; closing the panel cancels work. A runner error or precision exhaustion stops the sequence visibly. A continuous run selects Adaptive precision even if the draft used a legacy preset.

Adaptive selects dynamically sized multiples of 32, retaining exact input digits and at least 12 guard digits; no 4096-digit cutoff. Legacy Auto and manual 32–128 retain the original limit of 1e-100. Beyond that limit Adaptive selects >128 and forces the PM direct kernel, disables perturbation/series/BLA/verification and uses single-pixel native tiles. Center-locked halving uses BigInt only for navigation; no float64 coordinate round-trip. Extended direct still permits the general 19,200-pixel frame budget, but small frames are strongly recommended. Legacy reference and verification budgets remain; Adaptive uses the extended direct path for large iteration counts. No promise of useful frame rate or visually interesting structure at arbitrary coordinates.

The extended PM orbit compares the fixed-point squared-norm difference against a fixed-point magnitude envelope. Starting at 2q, propagate E'=8E+16q and compare against 32E'+8q; the constants deliberately overestimate truncation and first-escape error within the bounded coordinate domain. The diagnostic log is derived from the most significant nonzero limb, not a potentially underflowing conversion of q. An ambiguous threshold or E>1e-6 yields uncertain, not an interior/escape claim. This path costs O((precision/4)^2) per multiplication; it is not an interval-certified implementation.

The former 4096-digit and 1024-iteration Adaptive ceilings and fixed per-tile deadline are removed. Machine integer representation, memory, frame geometry and bounded result transport remain. Cancellation remains active. Literal infinite precision and guaranteed infinite detailed rendering are not implemented. Increasing the available precision does not recover missing center digits or prove membership. Legacy modes and Studio 4 are unchanged. Verification: PARTIAL. The navigation module from commit `42aaf1dc1a7b33221db104cd99b3a5300d57a113` was executed in an isolated JavaScript harness after stripping only TypeScript type syntax. 1200 exact center-locked halvings, legacy scale rejection, transition to extended direct, pixel distinction beyond binary64, numeric pan round trip and sample-anchored zoom passed. Full TypeScript/Rust/C++ build, PM execution and desktop tests NOT RUN; existing test sources retained. Manual acceptance: start/pause/resume/cancel, wheel/pan interruption, consecutive exact center-locked frames, cross the 1e-100 boundary with a small image, test direct threshold uncertainty and export only a completed frame.

The ordinary Explorer automatically hands off a blocked inward binary64 zoom (wheel, plus button or keyboard) to Adaptive Deep Zoom, imports the attempted viewport's rounded center and horizontal span, and starts a single native frame at 40×30. This is a one-way handoff for that visit; Back returns to the last ordinary viewport. It does not recover precision already lost in binary64. Editing a draft field pauses continuous scheduling so edits are not silently replaced by the next frame.

### Resource-driven follow-up (2026-12-12)
Adaptive computes the needed decimal places directly from normalized decimal exponents/significant digits, rounds up to a multiple of 32, and allocates limbs dynamically. The former 4096-place application ceiling is removed. Continuous zoom and manual inward Adaptive zoom increase the iteration budget to at least 256+4d, where d is the nonnegative decimal depth of the pixel scale (heuristic, not a membership proof). Extended direct precision also reserves ceil(limit*log10(8))+16 decimal places for the conservative fixed-point error envelope. Counts remain representable u32 on the wire. The direct path emits bounded tile fields, never a full reference orbit at high iteration counts. Escape colors are evaluated without a LUT proportional to a large iteration budget.

Deep jobs use internal process::execute_generated_series with no elapsed-time cutoff or generated-source byte ceiling; the native run-series mode suppresses variable and bytecode dumps but keeps the same JSON schema and VM math. Ordinary user-program execution retains its validation and deadlines. Cancel/unmount still terminate the process tree. Workers are clamped to OS available parallelism rather than eight for Deep Zoom; the shared semaphore uses host capacity while ordinary renderer retains its own eight-worker setting cap. Output caps, finite image sizes (160×120), and legacy numerical checks are retained. The direct kernel is quadratic in limb count and can become extremely slow; there is no guarantee of visually meaningful detail at an arbitrary fixed center. Physical memory, machine integer ranges and engine/container limits remain; this is not literal infinity.

Navigation-only smoke in isolated V8 (type syntax removed): starting at 1e-5000, 64 exact halvings, distinct deep samples, anchored zoom, pan round trip, legacy cutoff and normalized decimal parsing passed; final precision 18400, iterations 20336. Native execution/build and GUI NOT RUN. Existing automated test files unchanged.
