#!/bin/sh
set -eu
project_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)"
exec bash "$project_dir/Start-PlusMinus-Studio5.sh" "$@"
