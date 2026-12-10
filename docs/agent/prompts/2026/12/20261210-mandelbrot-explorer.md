---
id: "20261210-mandelbrot-explorer"
session_id: "20261210-mandelbrot-integration"
title: "Mandelbrot Explorer"
status: "in_progress"
---
# Mandelbrot Explorer

Feature, XL; user authorized implementation and one PR to master, not merge. Scope: canonical .pm mathematical raster/orbit, generic bounded C++ snapshots, one-shot runner, Rust TaskRegistry, React Studio 5 pane, tests, docs and benchmark. Preserve Studio 4, vector plot, legacy example, default launchers, limits and project-memory profile FULL. User acceptance includes UI palettes/zoom/pan/orbits/cancellation, real PM math, compatibility, tests and measured performance on supported platforms.

## Work and verification
Base 6643decee69fe97b67b4f098fff9126a4e7dc595 verified through GitHub. Prepared all core integration layers, including progressive preview and frame-only interior tests; source-only access via connector (local clone unavailable). Existing tests remain, new C++/Python/Rust/TS checks added. CI needs to execute full suite, package and benchmark; no GUI acceptance or benchmark numbers claimed. Previous isolated module tests are not full integration verification.

## Next
Review CI and GUI acceptance, check sequential VM performance and compare complex vs real component implementation. Close task only on evidence. See [Explorer guide](../../../MANDELBROT_EXPLORER.md).
