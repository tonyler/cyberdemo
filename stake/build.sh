#!/usr/bin/env bash
# Builds the stake page into ../web/stake, with the numbers the dashboard was last built from.
set -euo pipefail
cd "$(dirname "$0")"
export PATH="$HOME/.blood/bin:$PATH"
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$HOME/.local/wasm-tools/wasm-ld.sh}"
mkdir -p build
blood build --target wasm32-unknown-unknown --emit cdylib --opt s -o ../web/stake/growth.wasm
blood build -o build/stake
chmod 644 ../web/stake/growth.wasm
./build/stake
