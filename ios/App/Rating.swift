import Foundation

/// Decides when the app may ask the App Store for its rating prompt; iOS shows it at most three times in 365 days.
struct Rating {
    private static let day = 86_400.0
    private static let fewestDays = 3
    private static let firstPause = 7 * day
    private static let pause = 120 * day

    let store: UserDefaults

    /// Counts the days on which the app was opened.
    func opened(at now: Date) {
        if let last = store.object(forKey: "ratingLastOpened") as? Date, Calendar.current.isDate(last, inSameDayAs: now) { return }
        if store.object(forKey: "ratingFirstOpened") == nil { store.set(now, forKey: "ratingFirstOpened") }
        store.set(now, forKey: "ratingLastOpened")
        store.set(store.integer(forKey: "ratingDays") + 1, forKey: "ratingDays")
    }

    func isDue(at now: Date, version: String) -> Bool {
        guard let first = store.object(forKey: "ratingFirstOpened") as? Date else { return false }
        guard store.integer(forKey: "ratingDays") >= Self.fewestDays, now.timeIntervalSince(first) >= Self.firstPause else { return false }
        guard let asked = store.object(forKey: "ratingAsked") as? Date else { return true }
        return now.timeIntervalSince(asked) >= Self.pause && store.string(forKey: "ratingVersion") != version
    }

    /// iOS does not say whether it showed the prompt.
    func asked(at now: Date, version: String) {
        store.set(now, forKey: "ratingAsked")
        store.set(version, forKey: "ratingVersion")
    }
}
