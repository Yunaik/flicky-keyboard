#!/bin/sh
# Tests the iPhone keyboard in a simulator of its own: the views and the controller, then typing with the installed keyboard.
set -eu
cd "$(dirname "$0")/.."
folder="$(mktemp -d)"
runtime="$(xcrun simctl list runtimes ios | grep -o 'com.apple.CoreSimulator.SimRuntime.iOS-[0-9-]*' | tail -1)"
phone="$(xcrun simctl create 'Flicky tests' "${PHONE:-com.apple.CoreSimulator.SimDeviceType.iPhone-17}" "$runtime")"
trap 'xcrun simctl delete "$phone"; rm -rf "$folder"' EXIT
run() {
  xcodebuild "$@" -quiet -project ios/Flicky.xcodeproj -scheme Flicky -destination "id=$phone" -derivedDataPath "$folder" \
    -enableCodeCoverage YES
}
start() {
  xcrun simctl boot "$phone"
  xcrun simctl bootstatus "$phone" > /dev/null
}
start
run build-for-testing
xcrun simctl install "$phone" "$folder/Build/Products/Debug-iphonesimulator/Flicky.app"
# iOS reads these when it starts. Without the second one it ignores the first.
xcrun simctl spawn "$phone" defaults write -g AppleKeyboards -array 'en_US@sw=QWERTY;hw=Automatic' app.flicky.keyboard.keys
xcrun simctl spawn "$phone" defaults write -g AppleKeyboardsExpanded -int 1
xcrun simctl shutdown "$phone"
start
run test-without-building -resultBundlePath "$folder/result.xcresult"
xcrun xccov view --report --only-targets "$folder/result.xcresult"
