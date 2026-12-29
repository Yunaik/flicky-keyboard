// swift-tools-version: 5.9
// Tests the parts without UIKit on a Mac: scripts/test-ios.sh. Flicky.xcodeproj builds the app.
import PackageDescription

let package = Package(
    name: "Flicky",
    platforms: [.macOS(.v14)],
    targets: [
        .systemLibrary(name: "FlickyFFI", path: "FlickyFFI"),
        .target(name: "FlickyCore", dependencies: ["FlickyFFI"], path: "Core"),
        .target(name: "FlickyGuide", path: "App", exclude: ["Assets.xcassets", "PrivacyInfo.xcprivacy"], sources: ["Guide.swift", "Rating.swift"]),
        .testTarget(name: "FlickyTests", dependencies: ["FlickyCore", "FlickyGuide"], path: "Tests"),
    ]
)
