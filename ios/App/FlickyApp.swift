import SwiftUI

@main
struct FlickyApp: App {
    @AppStorage("tourSeen") private var tourSeen = false
    private let guide = Self.guide()

    var body: some Scene {
        WindowGroup {
            HomeView(guide: guide, isShown: tourSeen) { tourSeen = false }
                .fullScreenCover(isPresented: Binding(get: { !tourSeen }, set: { tourSeen = !$0 })) {
                    TourView(guide: guide) { tourSeen = true }
                }
        }
    }

    /// iOS picks one of the languages in App-Info.plist.
    private static func guide() -> Guide {
        guard let file = Bundle.main.url(forResource: "guide", withExtension: "json") else { fatalError("guide.json is missing") }
        do {
            return try Guide.load(from: file, language: Bundle.main.preferredLocalizations.first ?? "en")
        } catch {
            fatalError("guide.json: \(error)")
        }
    }
}
