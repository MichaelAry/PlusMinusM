# Mandelbrot Explorer (Studio 5)

**Status:** high-performance follow-up; see [High Performance Mandelbrot](HIGH_PERFORMANCE_MANDELBROT.md) for the updated algorithm, scheduler, diagnostic controls and verification. Full CI, GUI acceptance and performance results must be confirmed before merge. This change does not change the default Studio 4 launchers.

## Launch and controls
Build and stage the C++ runner using the [Studio 5 guide](../apps/studio/README.md). Open **Commands → Open Mandelbrot Explorer** or the activity rail icon. The panel is lazy-loaded and participates in the existing Dockview layout. Wheel zoom anchors at the cursor; +/− zoom at center; 0 resets; drag pans; click selects c; C cycles six palettes; Escape cancels. Keyboard shortcuts require canvas focus. Source opens the embedded canonical .pm in read-only Monaco. The orbit pane provides a separate auto-fit canvas, radius 2, optional overlay, table selection, playback, pause and step. Settings persist, buffers do not.

The standard frame is 480×360; preview 240×180; high 840×630. The UI presets preserve 4:3 to keep both extents fixed on quality changes. Requests debounce; optional cold preview precedes the final tiled frame. Later navigation uses previous-image reprojection and progressive tiles. The old raster is reprojected in the new viewport during drag or pending work. Orbit jobs are independent; palette changes only rebuild the LUT, never invoke the runner. Dedicated popout support is not implemented; use the existing docked layout.

## Mathematics and complexity
The single [canonical program](../examples/mandelbrot_interactive.pm) computes z0=0 and z(n+1)=z(n)^2+c. It uses zr_next=zr²−zi²+cr and zi_next=2*zr*zi+ci, retaining the old zr during both updates. First escape is strictly |z|²>4; zero means no escape detected by the finite iteration limit, not a proof of membership. Frame-only cardioid and period-2 disk checks skip interiors. Orbit mode always samples every iterate through first escape or maxIter. A complex-type implementation comparison and measured speedup are not yet established. The tile engine uses independent bounded runner processes, exact Brent recurrence detection and resumable cached states; the standalone frame/orbit path remains sequential.

For raster pixel centers re=centerRe+(x+.5−width/2)*pixelScale, im=centerIm−(y+.5−height/2)*pixelScale. The frontend works with continuous edge coordinates and equal scales. Zoom preserves the point under the cursor; letterbox mapping and DPR preserve geometry. The epsilon-based floor bounds double zoom precision. Frame runtime O(W H I), memory O(W H); orbit O(I) time and space. LUT O(I); recolor O(W H).

## Transport and execution
Generic emit_frame(width,height,values) validates positive integral dimensions (max 4096 each, 540000 pixels), exact row-major length and finite uint16 values. emit_series(stride,values) validates stride 1..16 and at most 8192 finite doubles. Each captures one immutable snapshot per type per execution, main thread only. Sync producers before emission. After #32, parallel-capable programs protect array indexing, resizing and snapshots through identity-based lock stripes; sequential programs skip array locking. See [Core architecture](technical/CORE.md). Impact on legacy performance must be measured. State resets per run; clear() still clears only vector events.

Runner retains the one-shot stdin-to-EOF JSON report. Example raster:
```json
{"raster":{"version":1,"width":1,"height":1,"format":"u16-le","encoding":"base64","data":"AgE="},"series":null}
```
Series payload is version 1, stride and numeric values. Orbit stride 5: iteration, Re, Im, modulus, escape flag. Base64 is explicitly little-endian, 460800 bytes for 480×360, 1440000 for 900×600. Vector plot 50000 event limit and Rust stdout 8 MiB cap are unchanged. Arbitrary programs combining large payloads remain subject to the total stdout cap.

Tauri embeds the same .pm via include_str, validates numerical parameters (32..1024 iterations), formats decimal literals because the scanner has no exponent syntax, uses the native fingerprint and one-shot adapter, registers in TaskRegistry, validates payloads, and reuses cancellation. No additional shell/fs capability. Raster and orbit have separate job lanes and ignore stale results. Raster uses a bounded tile queue and progressive event/replay protocol; see the performance guide. No history write per interactive render.

## Verification and benchmark
Run from root:
```sh
cmake -S . -B build/studio5 -DCMAKE_BUILD_TYPE=Release
cmake --build build/studio5 --config Release --parallel 2
ctest --test-dir build/studio5 -C Release --output-on-failure
node scripts/stage-native.mjs --build-dir build/studio5
node scripts/smoke-native.mjs --build-dir build/studio5
python3 tools/bench_mandelbrot_runner.py build/studio5/plusminus_runner > mandelbrot-benchmark.json
```
Use build/studio5/Release/plusminus_runner.exe for Windows multi-config builds. Run npm test/typecheck/lint:types/build:ui, cargo check/test/clippy and npm run tauri build as documented for Studio 5. Existing three-platform CI runs the real runner and Qt parity checks; Linux collects separate legacy and comparative tile benchmark artifacts. Timeouts are recorded as errors, not successful measurements. The script measures runner compile/execute/wall, payload bytes and Python decode time; it does not measure GUI end-to-end, Rust decode or cancellation latency. The UI exposes VM, runner, decode and LUT timing. No measured claim of first frame below two seconds is made.

Native tests cover snapshots, clear/reset, validation and real .pm cases c=0,1,2,-1,-2, last-iteration escape and legacy report modes. Rust and TS tests cover input/wire and viewport/palette/series. GUI/packaged Explorer and full CI require verification; no screenshot or measured performance is claimed in this initial PR.

## Advanced rendering

Open **Advanced rendering** from the Explorer toolbar for smooth escape, distance estimation, orbit traps, period colors, relief, subpixel antialiasing, custom gradient editing and full-resolution PNG export. [Advanced Mandelbrot Rendering guide](ADVANCED_MANDELBROT_RENDERING.md).

## Complex Dynamics Research Lab

Open **Research lab** with an optional selected c. Inspect orbit sensitivity, finite-time stability and residuals, compare filled Julia sets, explore real bifurcations, refine periodic cycles and component center candidates, export numerical CSV. [Research guide](COMPLEX_DYNAMICS_RESEARCH_LAB.md).

## Deep Zoom Engine

Open **Deep zoom** for exact decimal coordinates, bounded 32–128 decimal fixed-point arithmetic, reference perturbation, quadratic series and two-step BLA, tile-local reference, direct fallback, numerical diagnostics and differential verification. [Deep zoom guide](DEEP_ZOOM_ENGINE.md).
