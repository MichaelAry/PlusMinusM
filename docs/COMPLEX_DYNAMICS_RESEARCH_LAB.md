# Complex Dynamics Research Lab — Studio 5

Follow-up to #27–#29. Open **Mandelbrot Explorer → Research lab**. The previously selected parameter c is imported; otherwise the initial parameter is -0.75+0.1i. This is a separate research workspace, not a replacement for the high-performance or advanced rendering modes. Studio 4 client, generic VM instructions, default launcher and old examples remain unchanged.

All orbit, derivative, bifurcation and Newton arithmetic is performed in [examples/complex_dynamics_research.pm](../examples/complex_dynamics_research.pm) by the existing PlusMinus C++ VM. Rust schedules, validates and transports bounded results, while React displays them. No native Mandelbrot/Julia built-in or JS orbit calculator. All experiments use float64. No exact or interval-certified membership, cycle-period, Lyapunov or root claims.

## Orbit inspector

For fixed c and selectable z0, compute z(n+1)=z(n)^2+c. Set z0=0 for the critical orbit. Limit 1–512 iterations, lag p=1–64. Terminate after first strict escape, including an initially escaped state. For the critical orbit use radius 2; for arbitrary initial states use max(2, |c|). The dashed radius-2 circle in the orbit plot is a reference, not necessarily the actual bailout.

The series has stride 10: n, Re(z), Im(z), |z|, arg(z), |z(n)-z(n-1)|, ln|dz/dc|, finite-time mean log derivative, |z(n)-z(n-p)|, escaped flag. Step at n=0 is zero by convention; the undefined argument of z=0 is carried as 0 but omitted/labeled undefined in the corresponding graph/table. The lag residual is unavailable until n>=p (sentinel -1).

Sensitivity is computed with d0=0 (z0 fixed independently of c) and d(n+1)=2*z(n)*d(n)+1. Real/imaginary mantissas and logarithmic scaling reduce overflow; underflow/cancellation remain possible. Store ln|d| rather than the potentially huge |d|.

Finite-time Lyapunov diagnostic is (1/n) sum(k=1..n) ln|2*z(k)|. This deliberately excludes the critical derivative at z0=0 and is a finite-time shifted-orbit average, not the Lyapunov exponent of the original critical trajectory including z0. Any zero term yields the undefined/log-zero sentinel -1000000, also used at n=0 and zero sensitivity. The raw CSV retains these sentinel values. No positive finite-time value alone proves chaos.

The UI provides a complex-plane trajectory, selectable time series (real/imaginary, modulus, argument, step, log sensitivity, finite-time lambda, lag residual), modulus return map, synchronized iteration selection, playback/step, table and metrics. Use a selected iterate as the seed of the cycle solver. An argument branch cut can cause jumps in the argument plot.

## Filled Julia comparison

For one or two independently editable parameters c, vary z0 across the same rectangular viewport (240×180 or 480×360 UI presets; native bounded to those maximum dimensions). Edit center and visible horizontal span, choose 16–512 iterations and up to 8 workers. Both planes use the same pixel-center grid and resolution for meaningful visual comparisons. Radius is max(2, |c|). For each point, zero means no escape observed within the budget, and n+1 encodes first escape at iteration n (including n=0). This is a finite approximation of the filled Julia set, not just its boundary.

Palette switches recolor the returned escape buffer without invoking the runner. Change zoom/parameters and press Run experiment. Click a pixel to transfer its parameter and exact sample-center z0 to Orbit inspector. Current implementation renders after the complete bounded experiment; progress is live, not a progressive image.

## Real bifurcation experiment

x0=0, x(n+1)=x(n)^2+c, c in a user-selected subinterval of [-2, 0.25]. Choose 2–512 uniformly spaced inclusive parameter samples, 1–2048 burn-in iterations, 1–128 retained values per parameter. For each column, PM records c, x, valid flag and running mean ln|2x| over retained points. Escape marks remaining samples invalid; zero derivatives have the log-zero sentinel. Burn-in and retention are explicit, not claims of convergence. Diagram and final per-column finite-time average are synchronized on the parameter axis; plot gaps denote unavailable values. The displayed lambda scale clips values below -20; CSV retains all finite values and sentinels. Click a parameter to transfer it to Orbit inspector.

## Cycle and hyperbolic component center solvers

At fixed c, solve F(z)=f_c^p(z)-z=0. For a parameter center solve G(c)=f_c^p(0)=0. Both use a user-provided complex seed, p=1..32 and 1..64 accepted Newton steps. The derivatives follow from the chain rule; for F the derivative of f^p is the product of 2z along the orbit, minus one for F'. For G start d0=0 and use the sensitivity recurrence. Real complex division and bounded damped Newton are implemented in PM. At each Newton step, halve the step at most twelve times to seek strict residual reduction; abort invalid/escaping trial iterates rather than overflowing. Trial orbit norm and seed are bounded. Return converged only for residual <1e-12; otherwise report exhausted, singular derivative (squared modulus <1e-24), invalid orbit, or stalled search.

For a converged candidate, inspect divisors of requested p for a return residual <1e-8, report the earliest such divisor as candidate period and flag a lower-period solution. This is not a certified primitive period. For the cycle, compute the multiplier of that candidate period (preserve the actual derivative rather than subtracting/adding one); classify zero as machine-superattracting, modulus below 1-1e-8 attracting, above 1+1e-8 repelling, otherwise near-neutral. Center roots correspond to superattracting critical cycles at the exact root; the numerical candidate is not an exact root. A local Newton search can fail or converge to a different root. It is not a comprehensive search over all components/minibrots. A successful center can be inspected as a critical orbit or located on the original Mandelbrot plane.

## Controls, transport and export

A single active experiment lane cancels stale generations and uses the same TaskRegistry and bounded global runner semaphore as the previous renderers. Julia tiles up to 40×40 use emit_frame (u16-le Base64). Bifurcation columns are partitioned so each series has <=8192 values. Single orbit and Newton use emit_series; existing generic limits remain unchanged. The command accepts a tagged, validated experiment and bounded job ID. A Tauri Channel reports progress, then a bounded final reply carries typed rectangle/stride/value parts. Rust validates schema and numeric domains; frontend checks coverage, overlap, order and completion. No arbitrary source or filesystem path exposed. CSV exports numeric orbit/bifurcation/Newton results using a native save dialog and temporary file, fixed headers and 8 MiB limit. PNG export remains in Advanced rendering. Canonical research source is shown in read-only Monaco.

Parameter real/imaginary components are bounded to [-4,4], Julia zoom is float64-limited, and all input budgets are bounded. The laboratory uses independent process jobs rather than replacing VM threading. Results record wall time and sum of native VM time. No measured latency or performance promise.

## Verification

Run the existing native, frontend, Rust, Qt compatibility and packaging tests. From repo root:

```sh
cmake -S . -B build/studio5 -DCMAKE_BUILD_TYPE=Release
cmake --build build/studio5 --config Release --parallel 2
ctest --test-dir build/studio5 -C Release --output-on-failure
python3 tools/smoke_complex_dynamics.py build/studio5/plusminus_runner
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

Use build/studio5/Release/plusminus_runner.exe for Windows multi-config. Native differential tests exercise all five experiment kinds, analytic known cases, strict escape/initial escape, derivative and finite-time log averages, Julia tile seam, bifurcation partitions, Newton residual, period divisors and stability. Rust tests verify tile planning, validation and CSV; frontend tests cover assembly, coverage, orbit completeness and lower-period presentation. The independent Linux mathematical CI runs the research smoke before the existing differential benchmark. Manual desktop acceptance: import c, custom z0, chart/table/playback synchronization, Julia comparison/recolor/pixel selection, bifurcation selection, cycle/center examples and failures, locate center, cancel/restart, CSV and source pane. No GUI acceptance is claimed until checked.

Not included: external rays, certified component enumeration, arbitrary precision/perturbation, rigorous dimension/area estimation or proof of chaos. These are separate research projects rather than implied by finite sampling.
