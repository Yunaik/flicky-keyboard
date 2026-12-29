import Foundation
import Testing
@testable import FlickyGuide

@Suite struct RatingTests {
    private static let day = 86_400.0
    private let store: UserDefaults
    private let rating: Rating

    init() throws {
        store = try #require(UserDefaults(suiteName: FileManager.default.temporaryDirectory.appending(path: UUID().uuidString).path()))
        rating = Rating(store: store)
    }

    private func date(_ days: Double) -> Date { Date(timeIntervalSince1970: 1_800_000_000 + days * Self.day) }

    private func open(on days: Double...) { days.forEach { rating.opened(at: date($0)) } }

    @Test func aFreshInstallIsNotAsked() {
        #expect(!rating.isDue(at: date(0), version: "1.0"))
    }

    @Test func threeDaysOfUseInAWeekAreNeeded() {
        open(on: 0, 0.01, 0.02, 1)
        #expect(!rating.isDue(at: date(7), version: "1.0"))
        open(on: 2)
        #expect(!rating.isDue(at: date(6.9), version: "1.0"))
        #expect(rating.isDue(at: date(7), version: "1.0"))
    }

    @Test func aClockSetBackStillCountsTheDay() {
        open(on: 0, 8, 3)
        #expect(rating.isDue(at: date(8), version: "1.0"))
    }

    @Test func theNextRequestNeedsANewVersionAndAPause() {
        open(on: 0, 1, 7)
        rating.asked(at: date(7), version: "1.0")
        #expect(!rating.isDue(at: date(7 + 119.9), version: "1.1"))
        #expect(!rating.isDue(at: date(7 + 365), version: "1.0"))
        #expect(rating.isDue(at: date(7 + 120), version: "1.1"))
    }

    @Test func theAppRemembersAfterANewStart() {
        open(on: 0, 1, 7)
        #expect(Rating(store: store).isDue(at: date(7), version: "1.0"))
        rating.asked(at: date(7), version: "1.0")
        #expect(!Rating(store: store).isDue(at: date(8), version: "1.1"))
    }
}
