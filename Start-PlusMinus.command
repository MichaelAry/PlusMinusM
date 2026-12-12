#!/bin/bash
set -euo pipefail

root="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.cargo/bin:$PATH"

if [[ "$(uname -s)" != Darwin ]]; then
  echo 'Use Start-PlusMinus.sh on Linux or Start-PlusMinus.cmd on Windows.' >&2
  exit 1
fi

for tool in cmake c++ python3 node npm rustc cargo; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Missing $tool. See apps/studio/README.md for macOS prerequisites." >&2
    exit 1
  fi
done

build="$root/build/studio5-macos"
cmake -S "$root" -B "$build" -DCMAKE_BUILD_TYPE=Release
cmake --build "$build" --config Release --target plusminus_runner plusminus_native_tests --parallel 2
node "$root/scripts/stage-native.mjs" --build-dir "$build"
cd "$root/apps/studio"
npm ci --no-audit --no-fund
exec npm run tauri dev "$@"
