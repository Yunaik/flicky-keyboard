#!/bin/sh
# Builds the Rust engine for iPhones and for the simulator on Macs with Apple chips.
set -eu
cd "$(dirname "$0")/../core"
export IPHONEOS_DEPLOYMENT_TARGET=17.0
build() {
  cargo rustc -q --release -p flicky-ffi --target "$1" --crate-type staticlib
  mkdir -p "../native/$2"
  cp "target/$1/release/libflicky_ffi.a" "../native/$2/"
  strip -S "../native/$2/libflicky_ffi.a"
  ls -l "../native/$2/libflicky_ffi.a"
}
build aarch64-apple-ios iphoneos
build aarch64-apple-ios-sim iphonesimulator
