#!/bin/sh
# Builds the Rust engine for Android phones and for emulators on Intel computers.
set -eu
cd "$(dirname "$0")/../core"
build() {
  cargo rustc -q --release -p flicky-ffi --target "$1" --crate-type staticlib
  mkdir -p "../native/android/$2"
  cp "target/$1/release/libflicky_ffi.a" "../native/android/$2/"
  ls -l "../native/android/$2/libflicky_ffi.a"
}
build aarch64-linux-android arm64-v8a
build x86_64-linux-android x86_64
