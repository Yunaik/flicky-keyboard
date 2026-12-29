import XCTest

/// Types with the installed keyboard in the app. scripts/test-ios-phone.sh turns the keyboard on before.
final class TypingTests: XCTestCase {
    private static let rows = ["qwertyuiop", "asdfghjkl", "zxcvbnm"]
    private static let rowHeight = 52.0
    /// The space between the keys and the globe of iOS.
    private static let gapAboveGlobe = 6.0
    private let app = XCUIApplication()

    override func setUp() {
        continueAfterFailure = false
        app.launch()
        let skip = app.buttons["Skip"]
        if skip.waitForExistence(timeout: 5) { skip.tap() }
    }

    private var field: XCUIElement { app.textFields.firstMatch.exists ? app.textFields.firstMatch : app.textViews.firstMatch }

    /// The place of a letter with four rows of keys; shift and backspace are beside the last row of letters.
    private func place(_ name: String) throws -> CGPoint {
        let bottom = app.buttons["Next keyboard"].frame.minY - Self.gapAboveGlobe
        let unit = app.frame.width / 10
        func spot(_ row: Int, _ x: Double) -> CGPoint { CGPoint(x: x * unit, y: bottom - (3.5 - Double(row)) * Self.rowHeight) }
        if name == "back" { return spot(2, 9.25) }
        let row = try XCTUnwrap(Self.rows.firstIndex { $0.contains(name) })
        let column = try XCTUnwrap(Array(Self.rows[row]).firstIndex(of: Character(name)))
        return spot(row, [0.5, 1, 2][row] + Double(column))
    }

    /// Only the keys of Apple's keyboard are elements; those of Flicky are drawn.
    private func chooseFlicky() throws {
        let globe = app.buttons["Next keyboard"]
        XCTAssertTrue(globe.waitForExistence(timeout: 10))
        for _ in 0 ..< 3 where app.keyboards.keys.firstMatch.exists {
            globe.tap()
            Thread.sleep(forTimeInterval: 2)
        }
        XCTAssertFalse(app.keyboards.keys.firstMatch.exists, "Flicky is not turned on")
    }

    private func coordinate(_ point: CGPoint) -> XCUICoordinate {
        app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: point.x, dy: point.y))
    }

    private func type(_ word: String) throws {
        for letter in word { coordinate(try place(String(letter))).tap() }
    }

    private func swipe(_ name: String, dx: Double = 0, dy: Double = 0) throws {
        let start = try place(name)
        coordinate(start).press(forDuration: 0, thenDragTo: coordinate(CGPoint(x: start.x + dx, y: start.y + dy)), withVelocity: .fast, thenHoldForDuration: 0)
    }

    private func reads(_ text: String, line: UInt = #line) {
        let isThere = NSPredicate(format: "value == %@", text)
        let result = XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: isThere, object: field)], timeout: 5)
        XCTAssertEqual(result, .completed, "the field has \(field.value ?? "nothing")", line: line)
    }

    func testTheKeyboardCorrectsDeletesAndFindsEmoji() throws {
        field.tap()
        try chooseFlicky()
        try type("hwllo")
        try swipe("d", dx: 90)
        reads("Hello ")
        try type("hihi")
        try swipe("d", dx: 90)
        reads("Hello hi hi ")
        try swipe("g", dy: -90)
        reads("Hello hihi ")
        try swipe("k", dx: -90)
        reads("Hello ")
        try swipe("back", dx: -90)
        app.buttons["Search emoji"].tap()
        try type("pizza")
        coordinate(CGPoint(x: 30, y: try place("q").y - Self.rowHeight)).tap()
        reads("Hello 🍕")
    }
}
