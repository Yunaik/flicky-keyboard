#!/bin/sh
# Builds the HarmonyOS app and tests it on a running emulator. Each test installs it again, without its words and settings.
# HDC_TARGET names another device; a phone also needs HAP, the path of a signed app.
set -eu
cd "$(dirname "$0")/.."
deveco="${DEVECO:-/Applications/DevEco-Studio.app/Contents}"
export DEVECO_SDK_HOME="$deveco/sdk" JAVA_HOME="$deveco/jbr/Contents/Home"
export HDC="$DEVECO_SDK_HOME/default/openharmony/toolchains/hdc"
if [ -z "${HAP:-}" ]; then
  PATH="$JAVA_HOME/bin:$deveco/tools/node/bin:$PATH" "$deveco/tools/hvigor/bin/hvigorw" assembleHap --mode module -p product=default --no-daemon
fi
node --import ./scripts/resolve-ts.mjs --test "$@" tests/harmonyos/*.test.ts
