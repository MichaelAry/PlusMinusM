# High Performance Mandelbrot — Studio 5

## Scope and status

Follow-up to PR #27. The existing Studio 4 client, default launchers, original drawing example and generic VM semantics remain unchanged. The prior PR's malformed series JSON is corrected by closing the numeric array and object. All Mandelbrot recurrence, analytic membership shortcut, exact periodicity detection, grid coordinates and iteration continuation execute in the canonical `examples/mandelbrot_interactive.pm`. The host only schedules jobs, keys the cache by pixel geometry, mirrors completed conjugate samples, validates output, and renders data.

No measured speedup or packaged GUI acceptance is claimed until the new CI/benchmark and manual checks have passed.

## Algorithm and controls

- Cache squared real/imaginary parts after each iteration, reuse on the next step. Orbit mode still records every point through first strict |z|² > 4 or maxIter. No raster shortcut is used for orbit sampling.
- Raster-only cardioid and period-2 disk checks use a conservative absolute margin (1e-14). This is finite-precision arithmetic, not interval-certified proof.
- Brent checkpoint doubling detects exact equality of finite machine states using subtraction/truthiness (the language has no equality operator). No epsilon-based periodicity shortcut. Exact machine recurrence is distinct from proof of mathematical periodicity.
- For a centered real-axis viewport, calculate the upper half (including odd-height center row), mirror the completed results without computing another orbit. Disable symmetry for any nonzero imaginary center.
- A render consists of disjoint 16–40 square tiles; edge tiles are smaller. Work is ordered by distance to the normalized last pointer position, with a dynamic queue. The selected worker count is limited to 1–8 and OS-reported logical availability; a global semaphore caps simultaneous native tile processes across panes. These are isolated C++ runner processes, not new VM threads. Orbit has its own existing lane.
- Only a cold start optionally renders a 120×90, maxIter 32 preview before the final pass. Subsequent camera changes reproject the old frame while newly completed final tiles appear. No claim that differing preview pixel grids are exact final samples.
- Optional adaptive iteration budget = min(1024, base + 16 × floor(log2(max(1, 3.5/visible_width)))); this is a configurable heuristic, not a correctness guarantee. Manual base remains 32–1024. Reference preset disables all shortcuts, cache, adaptive and preview, uses one worker.

## Cache / continuation

A process-wide LRU retains at most 32 MiB of accounted pixel state/key allocations (excluding allocator overhead, in-flight work, and GUI buffers). Cache entries are keyed by both complete coordinate axes as exact f64 bit sequences, plus algorithm flags and iteration limit. The host reproduces the coordinate formula **only to compare cache keys**; actual pixel coordinates and orbit arithmetic stay in PM. This supports exact reuse on identical viewports and on aligned pans when complete sample coordinates match bit-for-bit. Snap pan to tiles is optional; floating-point roundoff, edge shape or nonaligned pans can still cause misses. No approximate numerical reuse. Different options do not share cached state.

At the same iteration limit: exact replay uses no runner. At a higher limit: the best lower cached state is used. Already escaped, analytic and exact machine-cycle pixels are copied; unresolved pixels continue at z_old. Cached states include iteration of escape, re, im, classification and work count. JSON parses f64 with round-trip precision and literals are emitted in ordinary decimal scanner syntax; excessively tiny nonzero states or oversized source fall back to a fresh tile rather than rounding. Brent checkpoints restart at continuation; classifications can be discovered at a different iteration, but the escape-time map must match the cold reference. Lower limits recompute unless an exact entry exists. Disabling cache prevents lookup and writes; clearing cache invalidates in-flight old writes using an epoch. Per-tile cache storage is bounded; complete-frame images are not used as numerical cache.

## Protocol

Existing `render_mandelbrot` and generic emit_frame / emit_series remain available. Tile command `render_mandelbrot_tiles` accepts a validated raster viewport plus workers, tile_size, analytic, periodic, symmetry, cache, resume and normalized focus coordinates. Native PM mode 3 emits one version-1 series of stride 5: [escape_iteration, zr, zi, class, iterations_executed_this_pass] per row-major pixel. Class codes: 0 unresolved, 1 escaped, 2 conservative analytic interior, 3 exact machine cycle. Tile ≤1600 pixels => ≤8000 values, under existing 8192 limit. Source ≤1 MiB, stdout ≤8 MiB, vector and raster caps unchanged. No new shell or filesystem permission.

Parent task registration, cancellation and progress use the existing registry. Cancel propagates to all active runner children and prevents new scheduling; internal errors cancel siblings without misreporting as user cancellation. Event mandelbrot-tile-v1 carries job ID, bounds, mirror flag, worker slot, cache origin, escape counts/classes/work and cumulative statistics. Final reply includes authoritative tile replay. Frontend listens before invoke, rejects stale generation and deduplicates replay. Coverage mask rejects overlapping or incomplete tiles. Palette and diagnostic changes do not invoke runner; only newly arrived tile rectangles are painted, with animation-frame batching for main canvas refresh.

## Controls and diagnostic layers

Expand PERFORMANCE. Choose workers, tile size, analytic tests, Brent, symmetry, cache, continuation, adaptive budget, cold preview, snap pan and clear cache. Reference/Optimized presets are useful for controlled comparison. Palette and layer selection do not trigger mathematics.

Layers: escape-time, classification, iterations this pass, cache source, worker slot, tile wall time. Mirrored rows have no newly executed work. Timing is log-scaled 0–1000 ms, saturated above; worker slot is a scheduling slot, not a physical CPU identity. Classification distinguishes unresolved from interior shortcuts. Old frame is only a visual placeholder; diagnostic views do not paint it under new tiles.

Statistics: planned/completed tiles, worker cap, fresh/resumed/reused/mirrored pixels, four classification counts, actual new iterations, baseline iteration budget implied by the output, avoided budget, wall time, sum of runner VM and compile times, new iterations/wall second, accounted cache memory and canvas paint/recolor sum. Worker times sum across parallel jobs and may exceed wall time. Avoided iteration budget is not measured elapsed-time speedup. Shortcuts and serialization can add overhead.

## Verification

Run the existing CMake/CTest, Studio 4 parity, 225 native methods, npm test/typecheck/lint:types/build:ui, cargo test/check/clippy and packaging checks. The CTest runner smoke compares cold optimized, scalar and continued maps on odd/even/noncentered grids, boundary c=-2, exact cycles and strict last-iteration escape. Rust tests verify tile coverage/mirroring, LRU keying, exact aligned pan, state validation, accounting and actual staged runner continuation. TS tests verify adaptive budget, mirror placement, diagnostics, and malformed payload rejection.

Compare Release runner kernels:
```sh
cmake -S . -B build/bench -DCMAKE_BUILD_TYPE=Release
cmake --build build/bench --target plusminus_runner --parallel 2
python3 tools/bench_mandelbrot_tiles.py build/bench/plusminus_runner --width 240 --height 180 --iterations 128 --workers 4 --repeats 3 > mandelbrot-tile-benchmark.json
```
Windows multi-config path: build/bench/Release/plusminus_runner.exe. Benchmark covers no-shortcut reference, analytic, Brent, parallel, symmetric parallel, lower-limit initial state and continuation. Each final escape map must equal the reference. It models host scheduling using Python and measures real runner wall/VM/compile times, iterations, subprocess count, payload bytes; it does not measure GUI/IPC or Rust cache overhead. CI runs a smaller differential comparison independently of platform builds and retains the original full-frame benchmark as a separate artifact. Benchmark timeouts/failures are not fabricated results.

Manual acceptance: switch every diagnostic layer/palette while rendering, check no new runner on recolor, test cancel/pan/zoom/close/reopen, increase maxIter at same viewport, replay, clear cache, reference compare, test odd-height symmetry and nonzero Im center, and observe actual responsiveness and memory on supported desktops. Full native/GUI acceptance must precede merge; no guaranteed two-second target or numerical speedup.

## Explicit non-scope

No JIT/VM-wide rewrite, no GPU math, no SIMD intrinsic, no deep-zoom/perturbation, no additional coloring mathematics. Approximate adaptive block-filling (Mariani–Silver) is not enabled for final maps. Pixel-level state reuse across nonaligned panning or different sample coordinates is not attempted. Current tile processes incur startup/compiler overhead; tune worker count and tile size using evidence.
