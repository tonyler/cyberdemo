#!/usr/bin/env bash
# Builds the dashboard into ../web/dashboard. Usage: ./build.sh [fresh]   ("fresh" first downloads the newest numbers)
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH"
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$HOME/.local/wasm-tools/wasm-ld.sh}"
if [ "${1:-}" = fresh ] || [ ! -f data/snapshot.json ]; then
  mkdir -p data
  curl -fsS --max-time 60 https://tonyler.github.io/cybernetics-dashboard/data/snapshot.json -o data/new.json
  mv data/new.json data/snapshot.json
fi
mkdir -p build
# One after the other: Blood stops a build when a second one starts on the same sources.
blood build --target wasm32-unknown-unknown --emit cdylib -o ../web/dashboard/crunch.wasm
blood build -o build/dash
chmod 644 ../web/dashboard/crunch.wasm
./build/dash
