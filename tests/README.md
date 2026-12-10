# Test coverage

The native registry has 401 individual methods: 225 original plus 176 additional methods. All new native IDs use the existing TEST_CLASS/TEST_METHOD source anchors and quick suite. No slow timing-based assertions were added. Existing slow tests are unchanged.

| Group | Added | Scope |
|---|---:|---|
| language_contract | 58 | Grammar, dynamic scopes, values, arrays, compatibility and errors |
| math_contract | 63 | Math aliases, arity, IEEE-754, complex arithmetic and identities |
| vm_contract | 20 | Child lifetime, locks, reuse, trace/profile and malformed bytecode |
| graphics_contract | 26 | Vector/raster/series transport, limits and worker restrictions |
| scientific_contract | 9 | Independent complex oracle, symmetry, escape budgets and row-major layout |

## Run

    cmake -S . -B build/native -DBUILD_TESTING=ON
    cmake --build build/native --config Release
    ctest --test-dir build/native -C Release --output-on-failure
    build/native/plusminus_native_tests --list
    build/native/plusminus_native_tests --run MathContract.TrigIdentityGrid
    build/native/plusminus_native_tests --suite full
    node scripts/verify-native-isolation.mjs --build-dir build/native

On multi-config generators use build/native/Release for the binary. In Studio 5 rebuild/stage native sidecars using the existing Studio scripts, open Native Test Laboratory, refresh, filter by group and select quick/full or individual cases; the source button resolves TEST_METHOD in tests/cpp. Packaged smoke checks assert the expanded manifest. See [Studio](../docs/technical/STUDIO.md) and [verification](../docs/technical/VERIFICATION.md).

## Limits

This is finite regression/contract coverage, not exhaustive proof. Existing scientific integration smoke scripts, Vitest, Cargo, Qt and packaging tests remain complementary. The Native Test Lab executes native tests via its sidecar and additionally includes a collapsible **Studio application self-checks** panel with 71 bounded TypeScript checks from tests/studio/studioChecks.ts. The same cases are exercised by Vitest; no test-only runner or dependencies are shipped. This panel has independent filter/selection/status/elapsed/error and read-only source excerpt, without touching native SQLite history, workspace or user files. It does not execute React DOM or Rust test binaries. Full GUI interactions, OS-specific file dialogs, cancellation and packaging require separate real-app verification. No CI or local compilation was performed by the connector author; new cases may expose existing defects. Do not mark the change accepted until checks run.
