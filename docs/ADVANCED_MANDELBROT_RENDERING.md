# Advanced Mandelbrot Rendering — Studio 5

Follow-up to High Performance Mandelbrot (#28). This mode enriches the existing Explorer rather than replacing the optimized escape-time path. Open **Mandelbrot Explorer → Advanced rendering**. Back returns to the original performance view; both share the bounded native process slots. Studio 4, the original example and generic VM instructions are unchanged. Implementation candidate until native/GUI acceptance and packaging are verified.

## Mathematical fields

All five fields per sample are computed in [mandelbrot_advanced.pm](../examples/mandelbrot_advanced.pm) using the existing C++ PlusMinus VM and real double arithmetic. Rust validates and transports the fields. TypeScript maps those fields into colors; it does not iterate Mandelbrot orbits.

Let z0=0 and z(n+1)=z(n)^2+c. First escape n is the first strict |z(n)|²>4, or zero when no escape has been observed within the budget. The escaped point is included in the orbit-trap sample.

| Field | Formula / interpretation |
|---|---|
| Escape | First escape iteration or 0 |
| Smooth | n+1-log(log(|z(n)|))/log(2), a continuous first-escape approximation; no post-escape iterations |
| Log distance | log(|z| log(|z|)/|d|/pixelScale), with d0=0, d(n+1)=2*z(n)*d(n)+1; an exterior estimate in output-pixel units, not a certified distance |
| Trap | Minimum over z1..z(n) of point, circle or cross distance; excluding z0 avoids the trivial zero for an origin trap |
| Period | Conservative cardioid/circle hint for periods 1 and 2, otherwise detected exact machine cycle; 0 means unknown |

The derivative is represented by real/imaginary mantissas and a log scale to reduce overflow. Extreme floating-point cancellation and underflow remain possible; no interval guarantee is made. Distance sentinel -1000000 is used for unavailable values. Exact-machine Brent recurrence permits stopping the raster orbit once a full repeated cycle has been seen; the trap minimum cannot change after that recurrence. Analytic hints alone do not skip trap samples. The period map is not a proof of all mathematical periods or membership.

## Color and lighting

Modes: discrete escape, smooth, exterior distance estimate, orbit traps, interior period, distance relief. Distance and trap gain change presentation only. Period colors use a deterministic cyclic mapping and distinguish unresolved period from exterior. The relief renderer uses finite differences of the retained log-distance samples, a configurable light azimuth/elevation and strength, and does not infer a 3D physical surface. It updates neighboring pixels as tiles arrive so final shading has consistent tile boundaries.

The palette editor offers six presets and two to eight editable gradient stops with fixed endpoints; position, color, add/delete, gamma, cycles, phase, reversal, interior and unknown colors. Style persists locally. Changing mapping, gradient or lighting never starts a runner. Switching trap geometry changes mathematical fields and requires rendering; changing trap gain does not. No GPU requirement.

## Sampling, controls and PNG

- Editable center Re/Im, visible horizontal width, output dimensions, iteration limit 32–1024, worker count 1–8.
- Wheel zoom anchored to cursor, drag pan, zoom buttons, reset, render/cancel, read-only canonical source in Monaco.
- Regular 1×1, 2×2, 3×3 or 4×4 subpixel grid. All subpixel fields are computed independently at global grid coordinates; color is averaged in linear RGB and encoded in sRGB. This avoids averaging escape indices (which would incorrectly blend interior and exterior before coloring).
- 2,100,000 total samples, width/height ≤4096, minimum sample scale derived from float64 precision. E.g. 1920×1080 at 1×, 1280×720 at 1×, 480×360 at up to 9×, 240×180 at 16×. Presets decrease AA when needed; manual input refuses incompatible settings. At maximum resolution, the scientific fields require about 42 MB per surface (plus canvas and temporary data); at most previous/current surfaces are retained.
- Export a completed image at native output size, without selection markers, toolbar or resampling. OS save dialog selects .png destination; Rust validates bounded Base64, PNG signature/IHDR/IEND and dimensions, refuses symlinks, writes via a temporary file. No generic filesystem grant. This is bounded container validation, not a full PNG decoder. Export is disabled while incomplete or canceled.

## Scheduling and transport

The original high-performance path is unchanged, including its continuation and cache. Advanced mode uses a separate kernel because every sample must retain all scientific fields and trap geometry affects them. It does not reuse the original scalar cache or store advanced fields in that cache. Palette changes reuse the in-memory surface; viewport/trap/iteration/AA changes render again.

The command render_mandelbrot_advanced(request, channel) schedules sample-grid tiles with side floor(40/s)*s, so every tile contains full groups of s² samples and at most 8000 numbers. Parent TaskRegistry progress and cancellation reuse the existing bounded global semaphore and one-shot runner. Center-first order, independent processes, no added privileges. PM emits generic stride-5 series; Rust validates all values, converts them to finite f32 little-endian for presentation and sends Base64 chunks over an ordered Tauri Channel. Arithmetic remains float64; field display precision is float32. Terminal completion includes job id, tile count, sample count, wall time and sums of compile/VM times. The frontend validates geometry, encoding, domains and coverage, rejects stale generations and refuses incomplete export. Prior completed image is a placeholder while new tiles appear. No giant full-frame IPC replay. See [Tauri channels](https://v2.tauri.app/develop/calling-frontend/).

## Tests and verification

Run from the root (Release):

```sh
cmake -S . -B build/studio5 -DCMAKE_BUILD_TYPE=Release
cmake --build build/studio5 --config Release --parallel 2
ctest --test-dir build/studio5 -C Release --output-on-failure
python3 tools/smoke_mandelbrot_advanced.py build/studio5/plusminus_runner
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

Use build/studio5/Release/plusminus_runner.exe for multi-config Windows builds. CTest tests actual PM fields against an independent Python oracle and exact split/full subpixel rows, three traps, strict escape, analytic/periodic cases and long orbit finiteness. Rust tests cover sample planning, budgets, field validation, packing and malformed PNG. Vitest tests cover field wire format, antialias color averaging, gradient control and numerical guardrails. The earlier #28 strict floating-point equality test is changed to tolerance; no numerical behavior is weakened.

Manual GUI acceptance: verify all six modes on the same finished surface, palette changes without any native jobs, change trap and compare, AA comparison at fixed view, relief tile seams, cancellation and repeated switching back to performance, export 720p and 1080p PNG, source pane, Windows/macOS/Linux. Measure latency and memory; no claimed speedup or real-time 1080p guarantee. Deep zoom, perturbation, Julia, advanced mathematical orbit analysis and arbitrary precision belong to later stages.
