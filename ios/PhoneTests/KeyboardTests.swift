import SwiftUI
import UIKit
import XCTest

@MainActor
final class KeyboardTests: XCTestCase {
    private var keyboard: TestKeyboard!
    private var window: UIWindow!
    private var field: FakeField { keyboard.field }
    private var boardView: BoardView { keyboard.view.subviews.compactMap { $0 as? BoardView }[0] }
    private var board: Board { boardView.board! }

    override func setUp() async throws {
        for key in ["settings", "learned"] { UserDefaults.standard.removeObject(forKey: key) }
        try open()
    }

    override func tearDown() async throws { close() }

    private func open() throws {
        keyboard = TestKeyboard()
        window = UIWindow(windowScene: try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene))
        let app = UIViewController()
        window.rootViewController = app
        window.makeKeyAndVisible()
        app.addChild(keyboard)
        app.view.addSubview(keyboard.view)
        keyboard.didMove(toParent: app)
        // Like iOS, this leaves the height to the keyboard.
        keyboard.view.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            keyboard.view.leadingAnchor.constraint(equalTo: app.view.leadingAnchor), keyboard.view.trailingAnchor.constraint(equalTo: app.view.trailingAnchor),
            keyboard.view.bottomAnchor.constraint(equalTo: app.view.bottomAnchor),
        ])
        window.layoutIfNeeded()
    }

    private func close() {
        window.isHidden = true
        keyboard.willMove(toParent: nil)
        keyboard.view.removeFromSuperview()
        keyboard.removeFromParent()
        window.rootViewController = nil
        keyboard = nil
        window = nil
    }

    private func middle(_ name: String) throws -> CGPoint {
        let index = try XCTUnwrap(board.layout.keys.firstIndex { $0.kind == name || $0.label.lowercased() == name }, "no key \(name)")
        let frame = board.frame(of: board.layout.keys[index], width: boardView.bounds.width)
        return CGPoint(x: frame.midX, y: frame.midY)
    }

    private func touch(at point: CGPoint, dx: Double = 0, dy: Double = 0, hold: Double = 0) {
        let touch = FakeTouch(point)
        boardView.touchesBegan([touch], with: nil)
        if hold > 0 { wait(hold) }
        if dx != 0 || dy != 0 {
            touch.place = CGPoint(x: point.x + dx, y: point.y + dy)
            boardView.touchesMoved([touch], with: nil)
        }
        boardView.touchesEnded([touch], with: nil)
    }

    private func touch(_ name: String, dx: Double = 0, dy: Double = 0, hold: Double = 0) throws {
        touch(at: try middle(name), dx: dx, dy: dy, hold: hold)
    }

    private func type(_ word: String) throws {
        for letter in word { try touch(String(letter)) }
    }

    private func waitUntil(_ isDone: () -> Bool) {
        for _ in 0 ..< 100 where !isDone() { wait(0.03) }
    }

    private func wait(_ seconds: Double) { RunLoop.main.run(until: Date(timeIntervalSinceNow: seconds)) }

    private func views<Kind: UIView>(_: Kind.Type, in view: UIView? = nil) -> [Kind] {
        (view ?? keyboard.view).subviews.flatMap { [$0 as? Kind].compactMap { $0 } + views(Kind.self, in: $0) }
    }

    func testTouchesWriteCorrectedText() throws {
        try type("hwllo")
        try touch("g", dx: 60)
        XCTAssertEqual(field.text, "Hello ")
        try touch("g", dx: -60)
        XCTAssertEqual(field.text, "")
    }

    func testTheTextOfTheFieldIsReadAfterAPause() throws {
        field.text = "thank yoi"
        keyboard.textDidChange(nil)
        keyboard.selectionDidChange(nil)
        wait(0.2)
        try touch("g", dx: 60)
        XCTAssertEqual(field.text, "thank you ")
    }

    func testAPasswordIsNeitherCorrectedNorLearned() throws {
        field.isSecureTextEntry = true
        keyboard.textDidChange(nil)
        try type("hwllo")
        // The words of an ordinary field appear a moment after the last touch.
        wait(0.1)
        XCTAssertEqual(board.options.words, [])
        try touch("g", dx: 60)
        XCTAssertEqual(field.text.trimmingCharacters(in: .whitespaces), "hwllo")
        close()
        XCTAssertNil(UserDefaults.standard.string(forKey: "learned"))
        try open()
    }

    func testASecondSwipeUpAddsTheOwnWord() throws {
        try type("zorgblat")
        try touch("g", dy: -60)
        XCTAssertNil(UserDefaults.standard.string(forKey: "learned"))
        // iOS reports the text between two swipes.
        wait(0.2)
        try touch("g", dy: -60)
        XCTAssertEqual(field.text, "Zorgblat ")
        XCTAssertEqual(UserDefaults.standard.string(forKey: "learned"), #"["zorgblat"]"#)
    }

    func testAWordKeptOnceInEachOfTwoKeyboardsIsLearned() throws {
        for learned in [nil, #"["zorgblat"]"#] {
            try type("zorgblat")
            try touch("g", dy: -60)
            keyboard.viewWillDisappear(false)
            XCTAssertEqual(UserDefaults.standard.string(forKey: "learned"), learned)
            close()
            try open()
        }
    }

    func testANumberFieldOpensTheSymbols() {
        field.keyboardType = .phonePad
        keyboard.textDidChange(nil)
        XCTAssertTrue(board.faces.contains { $0.label == "7" })
    }

    func testAnotherFieldOfTheSameKindIsNotASentMessage() throws {
        UserDefaults.standard.set(#"{"pinsPhrases":true}"#, forKey: "settings")
        close()
        try open()
        field.text = "See you soon"
        keyboard.textDidChange(nil)
        wait(0.2)
        field.text = ""
        field.documentIdentifier = UUID()
        keyboard.textDidChange(nil)
        wait(0.2)
        close()
        XCTAssertTrue(try XCTUnwrap(UserDefaults.standard.string(forKey: "settings")).contains(#""sentences":[]"#))
        try open()
    }

    func testWhichFieldsAreOrdinaryText() {
        for (change, expected): ((FakeField) -> Void, Field.Kind) in [
            ({ _ in }, .text), ({ $0.keyboardType = .webSearch }, .text), ({ $0.keyboardType = .emailAddress }, .plain),
            ({ $0.autocorrectionType = .no }, .plain), ({ $0.textContentType = .username }, .plain), ({ $0.keyboardType = .decimalPad }, .number),
        ] {
            let field = FakeField()
            change(field)
            XCTAssertEqual(Field(field).kind, expected)
        }
    }

    func testAFieldWithoutCapitalsGetsNone() throws {
        field.autocapitalizationType = .none
        keyboard.textDidChange(nil)
        try type("hwllo")
        try touch("g", dx: 60)
        XCTAssertEqual(field.text, "hello ")
    }

    func testEnterHideAndTheNextKeyboard() throws {
        try touch("back", dy: -60)
        XCTAssertEqual(field.text, "\n")
        try touch("back", dy: 60)
        try touch("shift", dy: 60)
        XCTAssertEqual(keyboard.calls, ["hide", "next"])
    }

    func testAHeldLetterMovesTheCursor() throws {
        try touch("g", dx: 60, hold: 0.6)
        XCTAssertFalse(field.moves.isEmpty)
        XCTAssertTrue(field.moves.allSatisfy { $0 > 0 })
    }

    func testCopyCutAndPaste() throws {
        try touch("c", dy: 60)
        XCTAssertEqual(board.notice, "Select text first")
        field.text = "one two"
        field.selectedText = "two"
        try touch("c", dy: 60)
        XCTAssertEqual(UIPasteboard.general.string, "two")
        try touch("x", dy: 60)
        XCTAssertEqual(field.text, "one ")
        try touch("v", dy: 60)
        XCTAssertEqual(field.text, "one two")
        try touch("a", dy: 60)
        XCTAssertEqual(board.notice, "iOS does not let keyboards select text")
        UIPasteboard.general.items = []
        try touch("v", dy: 60)
        XCTAssertEqual(board.notice, "The clipboard has no text")
    }

    func testThePasteKeyKeepsTheText() throws {
        UIPasteboard.general.string = "my address"
        try touch("layer", dy: -60)
        try touch("paste")
        XCTAssertEqual(field.text, "my address")
        XCTAssertTrue(UserDefaults.standard.string(forKey: "settings")?.contains("my address") == true)
    }

    func testWithoutFullAccessTheClipboardSaysWhy() throws {
        keyboard.access = false
        try touch("v", dy: 60)
        XCTAssertEqual(board.notice, "Allow Full Access in Settings to use the clipboard")
        try touch("c", dy: 60)
        XCTAssertEqual(board.notice, "Allow Full Access in Settings to use the clipboard")
    }

    func testTheSettingsPageChangesTheKeysAndClosesAgain() throws {
        try touch("layer", hold: 0.6)
        XCTAssertEqual(board.page?.title, "Settings")
        XCTAssertGreaterThan(board.pageHeight, 0)
        window.layoutIfNeeded()
        XCTAssertEqual(boardView.bounds.height, board.height, accuracy: 1)
        XCTAssertEqual(boardView.frame.minY, board.pageHeight, accuracy: 1)
        let list = try XCTUnwrap(views(UICollectionView.self).first)
        for _ in 0 ..< 30 where views(UISwitch.self).isEmpty {
            list.contentOffset.y += 150
            wait(0.03)
        }
        let middleRow = try XCTUnwrap(views(UISwitch.self).first)
        middleRow.isOn = false
        middleRow.sendActions(for: .valueChanged)
        XCTAssertNotNil(UserDefaults.standard.string(forKey: "settings"))
        close()
        try open()
        XCTAssertNil(board.page)
        XCTAssertEqual(board.pageHeight, 0)
    }

    func testAPageHasSwitchesAndChoicesThatWork() throws {
        var chosen: [String] = []
        func row(_ id: String, _ kind: String, _ value: String, _ options: String, pictures: String = "") -> String {
            #"{"id":"\#(id)","title":"\#(id)","value":"\#(value)","hint":"why","icon":"sound","pictures":[\#(pictures)],"kind":"\#(kind)","options":[\#(options)]}"#
        }
        let rows = [
            row("sound", "switch", "off", #""off","on""#), row("hand", "choice", "left", #""left","both""#),
            row("action", "choice", "Agent", #""Agent","Dictionary","Clipboard","Settings""#, pictures: #""agent_tone","book","clip","sliders""#), row("words", "open", "3", ""), row("typed", "info", "7", ""), row("flick", "word", "", ""),
        ].joined(separator: ",")
        let text = #"{"title":"Settings","back":"done","sections":[{"title":"Now","bars":[{"label":"Mon","value":3}],"rows":[\#(rows)]}]}"#
        let page = try JSONDecoder().decode(Page.self, from: Data(text.utf8))
        let host = UIHostingController(rootView: PageView(model: PageModel(page: page, sheet: board.sheet, labels: board.labels, needsAccess: true, picture: { [keyboard] in keyboard!.picture($0) }) { chosen.append("\($0) \($1)") }))
        window.rootViewController = host
        window.layoutIfNeeded()
        wait(0.3)
        let toggle = try XCTUnwrap(views(UISwitch.self, in: host.view).first)
        toggle.isOn = true
        toggle.sendActions(for: .valueChanged)
        XCTAssertEqual(chosen, ["sound 1"])
    }

    func testTheEmojiPanelWritesDeletesAndSearches() throws {
        try touch("back", dx: -60)
        wait(0.1)
        let grid = try XCTUnwrap(views(UICollectionView.self).first)
        grid.delegate?.collectionView?(grid, didSelectItemAt: IndexPath(item: 0, section: 1))
        XCTAssertEqual(field.text.count, 1)
        waitUntil { grid.contentSize.height > 1000 }
        try touch("3")
        XCTAssertGreaterThan(grid.contentOffset.y, 0)
        XCTAssertEqual(board.emoji?.group, 3)
        try touch("back")
        XCTAssertEqual(field.text, "")
        try touch("search")
        try type("pizza")
        waitUntil { board.options.words.first == "🍕" }
        XCTAssertEqual(board.search?.text, "pizza")
        touch(at: CGPoint(x: 20, y: board.stripHeight - 10))
        XCTAssertEqual(field.text, "🍕")
    }

    func testTheHeadingFollowsTheScrolledEmoji() throws {
        try touch("back", dx: -60)
        wait(0.1)
        let grid = try XCTUnwrap(views(UICollectionView.self).first)
        for group in [1, 4, 8, 0] {
            let first = try XCTUnwrap(grid.layoutAttributesForItem(at: IndexPath(item: 0, section: group)))
            grid.contentOffset.y = first.frame.minY
            XCTAssertEqual(board.emoji?.group, group)
        }
    }

    func testASwipeOnBackspaceOpensAndClosesTheEmojiInOnePlace() throws {
        let (place, height) = (try middle("back"), board.height)
        for isOpen in [true, false, true, false] {
            touch(at: place, dx: -60)
            XCTAssertEqual(board.emoji != nil, isOpen)
            XCTAssertEqual(views(EmojiView.self).isEmpty, !isOpen)
            XCTAssertEqual(try middle("back"), place)
            XCTAssertEqual(board.height, height)
        }
    }

    func testVoiceOverKnowsTheKeysBesideTheEmoji() throws {
        XCTAssertNil(boardView.accessibilityElements)
        try touch("back", dx: -60)
        func elements() throws -> [UIAccessibilityElement] { try XCTUnwrap(boardView.accessibilityElements as? [UIAccessibilityElement]) }
        let names = try elements().map(\.accessibilityLabel)
        XCTAssertEqual(try elements().filter { $0.accessibilityTraits.contains(.selected) }.map(\.accessibilityLabel), ["Recently used"])
        try touch("3")
        XCTAssertEqual(try elements().filter { $0.accessibilityTraits.contains(.selected) }.map(\.accessibilityLabel), ["Food & Drink"])
        XCTAssertEqual(names.count, board.bar.count + board.layout.keys.count)
        for name in ["Delete", "Search emoji", "Food & Drink", "ABC"] { XCTAssertTrue(names.contains(name), name) }
    }

    func testVoiceOverFindsEachKeyInItsPlaceAfterTheLayoutAndKeepsItWhileTheBarChanges() throws {
        let view = BoardView(picture: { [keyboard] in keyboard!.picture($0) }, isSpoken: { true }, react: { _ in })
        func elements() throws -> [UIAccessibilityElement] { try XCTUnwrap(view.accessibilityElements as? [UIAccessibilityElement]) }
        view.board = board
        view.frame = boardView.bounds
        view.layoutIfNeeded()
        let keys = try elements().suffix(board.layout.keys.count)
        XCTAssertEqual(keys.map(\.accessibilityFrameInContainerSpace), board.layout.keys.map { board.frame(of: $0, width: view.bounds.width) })
        let places = board.bar.count
        try type("hwllo")
        waitUntil { board.options.words.count > 1 }
        view.board = board
        XCTAssertNotEqual(board.bar.count, places)
        XCTAssertEqual(try elements().count, board.bar.count + keys.count)
        XCTAssertTrue(zip(keys, try elements().suffix(keys.count)).allSatisfy { $0 === $1 })
    }

    func testTheSearchFieldGoesBackToAllEmojiAndLettersCloseThem() throws {
        try touch("back", dx: -60)
        try touch("search")
        touch(at: CGPoint(x: 100, y: 5))
        XCTAssertNotNil(board.emoji)
        try touch("layer")
        XCTAssertNil(board.emoji)
        XCTAssertTrue(views(EmojiView.self).isEmpty)
    }

    func testHeldDeleteRepeatsUntilTheFingerLeaves() throws {
        field.text = "abcdefghijkl"
        keyboard.textDidChange(nil)
        wait(0.2)
        try touch("back", dx: -60)
        touch(at: try middle("back"), hold: 0.9)
        let left = field.text.count
        XCTAssertLessThan(left, 11)
        wait(0.3)
        XCTAssertEqual(field.text.count, left)
    }

    func testATouchOnAWordChoosesIt() throws {
        try type("hwllo")
        waitUntil { board.options.words.count > 1 }
        let words = try XCTUnwrap(board.options.words.count > 1 ? board.options.words : nil)
        touch(at: CGPoint(x: board.wordsWidth(boardView.bounds.width) / Double(words.count) * 1.5, y: 10))
        XCTAssertEqual(field.text.trimmingCharacters(in: .whitespaces), words[1])
    }

    func testACancelledTouchWritesNothing() throws {
        let touch = FakeTouch(try middle("g"))
        boardView.touchesBegan([touch], with: nil)
        boardView.touchesCancelled([touch], with: nil)
        boardView.touchesEnded([touch], with: nil)
        XCTAssertEqual(field.text, "")
        XCTAssertEqual(board.pressed, -1)
    }

    func testTheKeysAreDrawnInTheColoursOfTheTheme() throws {
        let light = try pixel()
        keyboard.overrideUserInterfaceStyle = .dark
        wait(0.1)
        XCTAssertNotEqual(try pixel(), light)
    }

    func testTheActionButtonInTheStripAnswersTouchesAndPicturesAreDrawn() throws {
        let flat = try pixel()
        close()
        UserDefaults.standard.set(#"{"bottomRow":false,"action":"dictionary","theme":"mountains"}"#, forKey: "settings")
        try open()
        XCTAssertNotEqual(try pixel(), flat)
        let touch = FakeTouch(CGPoint(x: boardView.bounds.width - 10, y: 10))
        boardView.touchesBegan([touch], with: nil)
        XCTAssertEqual(board.action?.isPressed, true)
        _ = try pixel()
        boardView.touchesEnded([touch], with: nil)
        XCTAssertEqual(board.page?.title, "Dictionary")
    }

    /// The colour between the keys at the lower left corner.
    private func pixel() throws -> [UInt8] {
        let image = UIGraphicsImageRenderer(bounds: boardView.bounds).image { boardView.layer.render(in: $0.cgContext) }
        let part = try XCTUnwrap(image.cgImage?.cropping(to: CGRect(x: 30, y: CGFloat(image.cgImage!.height) - 40, width: 1, height: 1)))
        var bytes = [UInt8](repeating: 0, count: 4)
        let context = CGContext(
            data: &bytes, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: CGColorSpaceCreateDeviceRGB(),
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
        )
        context?.draw(part, in: CGRect(x: 0, y: 0, width: 1, height: 1))
        return bytes
    }

    func testWordsAndSettingsAreThereAfterTheNextStart() throws {
        try type("zorgblat")
        try touch("g", dy: -60)
        close()
        try open()
        try type("zorgblat")
        try touch("g", dx: 60)
        XCTAssertEqual(field.text, "Zorgblat ")
    }

    func testUnreadableSettingsStartWithTheUsualOnes() throws {
        close()
        UserDefaults.standard.set("{", forKey: "settings")
        try open()
        try type("hwllo")
        try touch("g", dx: 60)
        XCTAssertEqual(field.text, "Hello ")
    }

    func testAClosedKeyboardLeavesTheMemory() throws {
        weak var old = keyboard
        autoreleasepool { close() }
        waitUntil { old == nil }
        XCTAssertNil(old)
        try open()
    }
}
