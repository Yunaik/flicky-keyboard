import CoreGraphics
import FlickyCore
import Foundation
import Testing

private let root = URL(filePath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

/// Files that the phone has fetched have a checksum before their name.
private func file(_ name: String) -> URL {
    if let dash = name.firstIndex(of: "-") { return root.appending(path: "downloads/\(name[name.index(after: dash)...])") }
    let folder = name.hasSuffix(".js") ? "ios/Resources" : name.hasSuffix(".svg") ? "entry/src/main/resources/base/media" : "entry/src/main/resources/rawfile"
    return root.appending(path: "\(folder)/\(name)")
}

private typealias ClusterRange = @convention(c) (CFString, CFIndex, Int) -> CFRange
private let clusterRange = unsafeBitCast(dlsym(dlopen(nil, RTLD_NOW), "CFStringGetRangeOfCharacterClusterAtIndex"), to: ClusterRange.self)

/// Presses delete once by the rule of Apple's text system; 4 names its clusters for deleting.
private func pressDelete(_ text: String) -> String {
    let text = text as NSString
    return text.length == 0 ? "" : text.substring(to: clusterRange(text, text.length - 1, 4).location)
}

/// A text field that deletes as iOS does.
private final class Field: Phone {
    var text = ""
    var board: Board?
    var kept: [String: String] = [:]
    var calls: [String] = []
    var felt: [String] = []

    func edit(deleteBefore: Int, insert: String) {
        let presses = deletions(units: deleteBefore, before: text, hasSelection: false, isReplacing: !insert.isEmpty)
        for _ in 0 ..< presses { text = pressDelete(text) }
        text += insert
    }
    func act(_ action: String) { calls.append(action) }
    func moveCursor(_ steps: Int) { calls.append("cursor \(steps)") }
    func enter() { text += "\n" }
    func hide() { calls.append("hide") }
    func switchKeyboard() { calls.append("switch") }
    func paste() { calls.append("paste") }
    func vibrate(_ strength: String) { felt.append(strength) }
    func click(_ sound: String) { felt.append(sound) }
    func keep(_ key: String, _ value: String) { kept[key] = value }
    func fetchWords(_ downloads: [Download]) { calls += downloads.map(\.name) }
    func draw(_ board: Board) { self.board = board }
}

@MainActor
private struct Typist {
    let field = Field()
    let brain: Brain

    init(settings: String = "", learned: String = "", language: String = "en") throws {
        brain = try Brain(phone: field, settings: settings, learned: learned, language: language, phoneLanguage: language, file: file)
        brain.setScreen(CGSize(width: 390, height: 844), isDark: false)
        brain.enterField(isText: true, capitalizes: true, layer: "letters")
    }

    func middle(_ name: String) throws -> CGPoint {
        let board = try #require(field.board)
        let key = try #require(board.layout.keys.first { $0.label == name || $0.kind == name })
        let frame = board.frame(of: key, width: 390)
        return CGPoint(x: frame.midX, y: frame.midY - board.stripHeight)
    }

    func touch(_ name: String, dx: Double = 0, dy: Double = 0) throws {
        let point = try middle(name)
        brain.down(1, point, at: 0)
        if dx != 0 || dy != 0 { brain.move(1, CGPoint(x: point.x + dx, y: point.y + dy)) }
        brain.up(1)
    }

    func type(_ word: String) throws {
        for letter in word { try touch(String(letter)) }
    }
}

@MainActor
@Suite(.serialized)
struct BrainTests {
    @Test func theSettingsSpeakTheLanguageOfThePhone() throws {
        let typist = try Typist(language: "de-CH")
        typist.brain.choose("settings", 0)
        #expect(typist.field.board?.page?.title == "Einstellungen")
        #expect(typist.field.board?.labels.done == "Fertig")
    }

    @Test func aFreshInstallAsksForTheLanguageOfThePhone() throws {
        let typist = try Typist(language: "fr")
        #expect(typist.field.board?.page?.sections.first?.rows.map(\.id) == ["start fr", "start en"])
        typist.brain.choose("start fr", 0)
        #expect(typist.field.board?.page == nil)
        #expect(typist.field.board?.layout.keys.first?.label == "a")
    }

    @Test func theBarShowsTheSwipeOfEachWordAndFillsWhileTheFingerMoves() async throws {
        let typist = try Typist()
        try typist.type("tje")
        // The words are ranked after the touch.
        try await Task.sleep(for: .milliseconds(200))
        #expect(typist.field.board?.bar.first?.text == "↑ Tje")
        let point = try typist.middle("g")
        typist.brain.down(1, point, at: 0)
        typist.brain.move(1, CGPoint(x: point.x + 20, y: point.y))
        #expect(typist.field.board?.bar.contains { $0.share > 0 && $0.share < 1 && !$0.fill.isEmpty } == true)
        typist.brain.up(1)
    }

    @Test func thePagesHaveTabsAndPicturesAboveTheKeys() throws {
        let typist = try Typist()
        typist.brain.choose("settings", 0)
        #expect(typist.field.board?.page?.tabs?.names.first == "Look")
        typist.brain.choose("themes", 0)
        let board = try #require(typist.field.board)
        #expect(board.pageHeight > 0 && !board.layout.keys.isEmpty)
        #expect(board.page?.sections.first?.tiles?.filter(\.isChosen).map(\.id) == ["theme teal"])
    }

    @Test func correctsAWordWithTheRustEngine() throws {
        let typist = try Typist()
        try typist.type("tje")
        try typist.touch("g", dx: 60)
        #expect(typist.field.text == "The ")
        try typist.touch("g", dx: -60)
        #expect(typist.field.text == "")
    }

    @Test(arguments: [("th", "thai", "กี้"), ("lo", "lao", "ລີ້"), ("km", "khmer", "ខ្មែ"), ("my", "burmese", "ကေ"), ("bo", "tibetan", "ལྷྀ")])
    func aSwipeDeletesALetterWithAllItsMarks(language: String, letters: String, letter: String) throws {
        let typist = try Typist(settings: #"{"language":"\#(language)","letters":{"\#(language)":"\#(letters)"}}"#)
        typist.field.text = letter + letter
        typist.brain.sync(letter + letter, hasOther: false)
        try typist.touch("space", dx: -60)
        #expect(typist.field.text == letter)
    }

    @Test(arguments: ["สวัสดี", "می\u{200C}خواهم", "שָׁלוֹם", "हिन्दी"])
    func undoRemovesAPastedTextWithMarks(text: String) throws {
        let typist = try Typist()
        try typist.type("a")
        typist.brain.pasted(text)
        try typist.touch("z", dy: 45)
        #expect(typist.field.text == "A")
    }

    @Test func germanWordsKeepTheirLetters() throws {
        let typist = try Typist(settings: #"{"letters":{"en":"qwerty","de":"qwertz"}}"#)
        try typist.touch("shift", dy: -45)
        try typist.type("schon")
        try typist.touch("g", dx: 60)
        try typist.type("fur")
        try typist.touch("g", dx: 60)
        #expect(typist.field.text == "Schon für ")
    }

    @Test func holdingBackspaceShowsShortcutsAfterTheHoldTime() async throws {
        let typist = try Typist()
        typist.brain.down(1, try typist.middle("back"), at: 0)
        #expect(typist.field.board?.faces.contains { $0.label == "copy" } == false)
        try await Task.sleep(for: .milliseconds(500))
        #expect(typist.field.board?.faces.contains { $0.label == "copy" } == true)
        typist.brain.up(1)
        #expect(typist.field.board?.faces.contains { $0.label == "copy" } == false)
    }

    @Test func aPressedKeyChangesOnlyTheHighlight() throws {
        let typist = try Typist()
        try typist.type("a")
        let before = try #require(typist.field.board)
        typist.brain.down(1, try typist.middle("g"), at: 0)
        let after = try #require(typist.field.board)
        #expect(after.layout.keys[after.pressed].label == "g")
        #expect(after.popUp?.label == "g")
        #expect(after.hasSameKeys(as: before))
        typist.brain.setScreen(CGSize(width: 844, height: 390), isDark: false)
        #expect(typist.field.board?.hasSameKeys(as: before) == false)
    }

    @Test func keepsSettingsAndWordsForTheNextStart() throws {
        let first = try Typist()
        first.brain.pasted("my address")
        let second = try Typist(settings: first.field.kept["settings"] ?? "", learned: #"["flick"]"#)
        try second.touch("layer", dy: -45)
        #expect(second.field.board?.faces.contains { $0.label == "my address" } == true)
    }

    @Test func unreadableSettingsStopTheStartWithAnError() {
        #expect(throws: Brain.ScriptError.self) { try Typist(settings: "{") }
    }

    @Test func staysCurrentUntilAnotherCopyStoresSomething() throws {
        let typist = try Typist()
        #expect(typist.brain.isCurrent(settings: "", learned: ""))
        try typist.touch("shift", dy: -45)
        typist.brain.stop()
        let settings = try #require(typist.field.kept["settings"])
        #expect(typist.brain.isCurrent(settings: settings, learned: ""))
        #expect(!typist.brain.isCurrent(settings: "", learned: ""))
        #expect(!typist.brain.isCurrent(settings: settings, learned: #"["flick"]"#))
    }

    @Test func aWordKeptOnceInEachOfTwoShowingsIsLearned() throws {
        let typist = try Typist()
        for _ in 1 ... 2 {
            typist.brain.enterField(isText: true, capitalizes: true, layer: "letters")
            try typist.type("zqxv")
            try typist.touch("g", dx: 60)
            try typist.type("a")
            typist.brain.stop()
        }
        #expect(typist.field.kept["learned"] == #"["zqxv"]"#)
    }

    @Test func eachTouchIsFeltAndHeard() throws {
        let typist = try Typist()
        try typist.touch("a")
        #expect(typist.field.felt == ["light", "letter"])
    }

    @Test func settingsAreAPageAndTheActionButtonMovesToTheStrip() throws {
        let typist = try Typist()
        typist.brain.choose("settings", 0)
        let first = try #require(typist.field.board?.page)
        typist.brain.choose("tab", (first.tabs?.names.count ?? 0) - 1)
        #expect(typist.field.board?.page?.sections.first?.bars.count == 7)
        typist.brain.choose("tab", 1)
        let page = try #require(typist.field.board?.page)
        #expect(page.sections.flatMap(\.rows).contains { $0.id == "bottomRow" && $0.kind == .choice && $0.value == "shown" && !$0.hint.isEmpty })
        typist.brain.choose("bottomRow", 1)
        typist.brain.choose("action", 0)
        typist.brain.choose(page.back, 0)
        let board = try #require(typist.field.board)
        #expect(board.page == nil)
        #expect(board.wordsWidth(390) == 338)
        typist.brain.down(1, CGPoint(x: 380, y: -10), at: 0)
        #expect(typist.field.board?.action?.isPressed == true)
        typist.brain.up(1)
        #expect(typist.field.board?.notice.contains("agent") == true)
    }

    @Test(arguments: ["pearl", "contrast"])
    func thePressedActionButtonHasTheInkOfPressedKeys(theme: String) throws {
        let typist = try Typist(settings: #"{"theme":"\#(theme)","bottomRow":false}"#)
        let palette = try #require(typist.field.board?.palette)
        let resting = try #require(typist.field.board?.action)
        #expect(resting.ink(in: palette) == resting.face.ink)
        #expect(resting.face.ink != palette.ink)
        typist.brain.down(1, CGPoint(x: 380, y: -10), at: 0)
        let pressed = try #require(typist.field.board?.action)
        #expect(pressed.isPressed)
        #expect(pressed.ink(in: palette) == palette.ink)
    }

    @Test func theSearchFindsAnEmojiAndWritesIt() throws {
        let typist = try Typist()
        try typist.touch("back", dx: -45)
        try typist.touch("search")
        #expect(typist.field.board?.search?.text == "")
        for letter in ["p", "i", "z"] { try typist.touch(letter) }
        #expect(typist.field.board?.search?.text == "piz")
        typist.brain.tapBar(0)
        #expect(typist.field.text == "🍕")
    }

    @Test func theEmojiPanelHasAllGroups() throws {
        let typist = try Typist()
        try typist.touch("back", dx: -45)
        #expect(typist.field.board?.emoji != nil)
        typist.brain.scrolledTo(3)
        #expect(typist.field.board?.emoji?.group == 3)
        #expect(typist.field.board?.notice == "Food & Drink")
        let groups = typist.brain.emojiGroups()
        #expect(groups.count == 9)
        #expect(groups.allSatisfy { $0.emojis.count == $0.shown.count && !$0.emojis.isEmpty })
        typist.brain.pickEmoji("🤷‍♀️")
        try typist.touch("back")
        #expect(typist.field.text == "")
    }

    @Test func aBrokenDictionaryStopsTheStart() {
        let field = Field()
        #expect(throws: Brain.ScriptError.self) {
            try Brain(phone: field, settings: "", learned: "", language: "en", phoneLanguage: "en") { file($0 == "en.dict" ? "en.pairs" : $0) }
        }
    }

    @Test func startsAndAnswersFast() throws {
        let clock = ContinuousClock()
        var typist: Typist?
        let start = try clock.measure { typist = try Typist() }
        let word = try clock.measure { try typist?.type("keyboard") }
        print("start \(start), one letter \(word / 8)")
        #expect(start < .seconds(1))
        #expect(word / 8 < .milliseconds(16))
    }
}

struct PartTests {
    @Test(arguments: [("abc", 2, 2), ("a👍🏽", 4, 1), ("a❤️", 2, 1), ("é", 1, 1), ("ab", 5, 5), ("", 0, 0)])
    func deletesWholeCharacters(text: String, units: Int, presses: Int) {
        #expect(deletions(units: units, before: text, hasSelection: false, isReplacing: false) == presses)
    }

    @Test(arguments: [
        "กี้", "ន្ត្រី", "क्षि", "می\u{200C}خ", "e\u{301}\u{302}", "ก\u{301}", "か\u{3099}", "\u{1112}\u{1161}\u{11AB}", "👨‍👩‍👧🇩🇪",
        "a\u{487}", "ש\u{591}", "က\u{109D}", "\u{1200}\u{135D}", "\u{1900}\u{193B}", "\u{1A00}\u{1A17}",
    ])
    func countsThePressesOfTheTextSystem(text: String) {
        var (rest, presses) = (text, 0)
        while !rest.isEmpty { (rest, presses) = (pressDelete(rest), presses + 1) }
        #expect(deletions(units: text.utf16.count, before: "a" + text, hasSelection: false, isReplacing: false) == presses)
    }

    @Test func aSelectionTakesTheFirstPress() {
        #expect(deletions(units: 3, before: "one", hasSelection: true, isReplacing: false) == 1)
        #expect(deletions(units: 3, before: "one", hasSelection: true, isReplacing: true) == 4)
        #expect(deletions(units: 0, before: "one", hasSelection: true, isReplacing: true) == 0)
    }

    @Test(arguments: [
        ("See you", nil, nil, true, false), (nil, nil, nil, false, false), ("", "", "", false, false),
        ("See", nil, " you", true, true), ("See ", "you", nil, true, true), (nil, "See you", nil, true, true), (nil, nil, nil, true, true),
    ] as [(String?, String?, String?, Bool, Bool)])
    func seesTextBesideTheOneBeforeTheCursor(before: String?, selected: String?, after: String?, hasText: Bool, expected: Bool) {
        #expect(hasOtherText(before: before, selected: selected, after: after, hasText: hasText) == expected)
    }

    @Test func readsColours() {
        #expect(colour("") == nil)
        #expect(colour("#FF8000")?.components?.map { ($0 * 255).rounded() } == [255, 128, 0, 255])
        #expect(colour("rgba(255, 0, 51, 0.1)")?.components == [1, 0, 0.2, 0.1])
    }

    @Test func readsEveryPictureOfTheApp() throws {
        let folder = file("shift.svg").deletingLastPathComponent()
        let files = try FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil).filter { $0.pathExtension == "svg" }
        #expect(files.count > 60)
        for file in files {
            let picture = try Picture(contentsOf: file)
            let frame = CGRect(origin: .zero, size: picture.size)
            #expect(!picture.shapes.isEmpty)
            #expect(picture.shapes.allSatisfy { frame.contains($0.path.boundingBoxOfPath) }, "\(file.lastPathComponent)")
        }
    }

    @Test func theTwoTonePictureHasAFaintPart() throws {
        let picture = try Picture(contentsOf: file("backspace_tone.svg"))
        #expect(picture.shapes.contains { $0.opacity < 0.5 })
        #expect(picture.shapes.contains { $0.opacity == 1 })
    }
}
