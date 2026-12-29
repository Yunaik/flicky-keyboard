#!/bin/sh
# Tests the iOS code that needs no UIKit on this Mac.
set -eu
cd "$(dirname "$0")/.."
(cd core && cargo rustc -q --release -p flicky-ffi --target aarch64-apple-darwin --crate-type staticlib)
# Without Xcode, Swift does not search the folder with its own test framework.
tools="$(xcode-select -p)/Library/Developer"
if [ -d "$tools/Frameworks/Testing.framework" ]; then
  set -- -Xswiftc -F"$tools/Frameworks" -Xlinker -F"$tools/Frameworks" -Xlinker -rpath -Xlinker "$tools/Frameworks" \
    -Xlinker -rpath -Xlinker "$tools/usr/lib" "$@"
fi
swift test --package-path ios -Xlinker -L"$PWD/core/target/aarch64-apple-darwin/release" "$@"
