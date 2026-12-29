#!/bin/sh
# Builds the Rust engine for the phone (native/), the browser and the tests (core/target).
set -eu
cd "$(dirname "$0")/../core"
cargo rustc -q --release -p flicky-ffi --target aarch64-unknown-linux-ohos --crate-type staticlib
cargo rustc -q --release -p flicky-ffi --target wasm32-unknown-unknown --crate-type cdylib
mkdir -p ../native/arm64-v8a
cp target/aarch64-unknown-linux-ohos/release/libflicky_ffi.a ../native/arm64-v8a/
cp target/wasm32-unknown-unknown/release/flicky_ffi.wasm ../native/
ls -l ../native/arm64-v8a/libflicky_ffi.a ../native/flicky_ffi.wasm
