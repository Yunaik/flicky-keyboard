#!/bin/sh
# Builds the iPhone app and sends it to TestFlight: release-ios.sh <Apple team id> <build number>.
# Xcode must be signed in to the team, and App Store Connect must have an app with the bundle identifier.
set -eu
team="${1:?the Apple team id is missing}"
build="${2:?the build number is missing}"
cd "$(dirname "$0")/.."
out="$(mktemp -d)"
sh scripts/build-ios-native.sh
xcodebuild -project ios/Flicky.xcodeproj -scheme Flicky -destination 'generic/platform=iOS' \
  -archivePath "$out/Flicky.xcarchive" -allowProvisioningUpdates \
  DEVELOPMENT_TEAM="$team" CURRENT_PROJECT_VERSION="$build" archive
cat > "$out/options.plist" <<END
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>$team</string>
</dict>
</plist>
END
xcodebuild -exportArchive -archivePath "$out/Flicky.xcarchive" -exportOptionsPlist "$out/options.plist" -allowProvisioningUpdates
