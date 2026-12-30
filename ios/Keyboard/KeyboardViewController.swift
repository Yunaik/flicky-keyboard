import os
import SwiftUI
import UIKit

/// Connects the script to the text field of the current app.
@objc(KeyboardViewController)
class KeyboardViewController: UIInputViewController {
    private static let pauseBeforeReading = 0.12
    private static let allCorners: CACornerMask = [.layerMinXMinYCorner, .layerMaxXMinYCorner, .layerMinXMaxYCorner, .layerMaxXMaxYCorner]
    private let log = Logger(subsystem: "app.flicky.keyboard", category: "start")
    private var brain: Brain?
    private var pictures: [String: Picture] = [:]
    private var field: Field?
    private var shownFor: (size: CGSize, isDark: Bool)?
    private var reading: Timer?
    private let feedback = Feedback()
    private var page: (model: PageModel, host: UIViewController)?
    private var emojiView: EmojiView?
    private lazy var boardView = BoardView(picture: { [unowned self] in picture($0) }, isSpoken: { UIAccessibility.isVoiceOverRunning }, react: { [weak self] in self?.touched($0) })
    private lazy var height = boardView.heightAnchor.constraint(equalToConstant: 0)
    /// Where the page above the board ends.
    private lazy var boardTop = boardView.topAnchor.constraint(equalTo: view.topAnchor)

    /// Lets touches near the screen edges arrive without delay.
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }

    override func viewDidLoad() {
        super.viewDidLoad()
        boardView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(boardView)
        // iOS takes the keyboard's height from its content, but sets a required one while the keyboard moves.
        height.priority = .init(999)
        NSLayoutConstraint.activate([
            boardTop, boardView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            boardView.leadingAnchor.constraint(equalTo: view.leadingAnchor), boardView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])
        registerForTraitChanges([UITraitUserInterfaceStyle.self]) { (controller: KeyboardViewController, _) in
            controller.showScreen(width: controller.view.bounds.width)
        }
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        brain = currentBrain()
        shownFor = nil
        // iOS reads the height before the first layout, and its panel stays taller than the keys otherwise.
        showScreen(width: UIScreen.main.bounds.width)
        enterField()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        showScreen(width: view.bounds.width)
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        reading?.invalidate()
        brain?.stop()
    }

    override func textDidChange(_ textInput: UITextInput?) {
        super.textDidChange(textInput)
        showScreen(width: view.bounds.width)
        if Field(textDocumentProxy) != field { enterField() } else { readSoon() }
    }

    override func selectionDidChange(_ textInput: UITextInput?) {
        super.selectionDidChange(textInput)
        readSoon()
    }

    private static let words = WordStore(folder: URL.applicationSupportDirectory.appending(path: "words"))

    /// Has the script, the dictionaries and the pictures.
    var resources: Bundle { .main }

    private static func file(_ name: String, in resources: Bundle) throws -> URL {
        guard let url = resources.url(forResource: name, withExtension: nil) ?? words.place(of: name) else { throw CocoaError(.fileNoSuchFile) }
        return url
    }

    /// Another copy of the keyboard may have stored settings and words since this one was shown.
    private func currentBrain() -> Brain {
        let store = UserDefaults.standard
        let (settings, learned) = (store.string(forKey: "settings") ?? "", store.string(forKey: "learned") ?? "")
        if let brain, brain.isCurrent(settings: settings, learned: learned) { return brain }
        return startBrain(settings: settings, learned: learned)
    }

    private func startBrain(settings: String, learned: String) -> Brain {
        // iOS picks one of the languages in Keyboard-Info.plist.
        let language = Bundle.main.preferredLocalizations.first ?? "en"
        let file = { [resources] in try Self.file($0, in: resources) }
        for (settings, learned) in [(settings, learned), ("", learned), (settings, "")] {
            do {
                return try Brain(phone: self, settings: settings, learned: learned, language: language, phoneLanguage: Locale.preferredLanguages.first ?? language, file: file)
            } catch {
                log.error("starting with less of what is stored: \(error, privacy: .private)")
            }
        }
        do {
            return try Brain(phone: self, settings: "", learned: "", language: language, phoneLanguage: Locale.preferredLanguages.first ?? language, file: file)
        } catch {
            fatalError("the keyboard did not start: \(error)")
        }
    }

    func picture(_ name: String) -> Picture {
        if let known = pictures[name] { return known }
        do {
            let read = try Picture(contentsOf: Self.file("media/\(name).svg", in: resources))
            pictures[name] = read
            return read
        } catch {
            fatalError("\(name).svg is not readable: \(error)")
        }
    }

    private func enterField() {
        let field = Field(textDocumentProxy)
        self.field = field
        brain?.enterField(isText: field.kind == .text, capitalizes: field.capitalizes, layer: field.kind == .number ? "symbols" : "letters")
        read()
    }

    /// Reads the text once typing pauses, because each edit from here also reports a change.
    private func readSoon() {
        reading?.invalidate()
        reading = .scheduledTimer(withTimeInterval: Self.pauseBeforeReading, repeats: false) { [weak self] _ in
            MainActor.assumeIsolated { self?.read() }
        }
    }

    private func read() {
        let (proxy, before) = (textDocumentProxy, textDocumentProxy.documentContextBeforeInput)
        let hasOther = hasOtherText(before: before, selected: proxy.selectedText, after: proxy.documentContextAfterInput, hasText: proxy.hasText)
        brain?.sync(before ?? "", hasOther: hasOther)
    }

    private func showScreen(width: Double) {
        guard width > 0 else { return }
        // A keyboard has no window scene on some systems.
        let screen = view.window?.windowScene?.screen ?? UIScreen.main
        let size = CGSize(width: width, height: screen.bounds.height)
        let isDark = textDocumentProxy.keyboardAppearance == .dark || traitCollection.userInterfaceStyle == .dark
        if let shownFor, shownFor == (size, isDark) { return }
        shownFor = (size, isDark)
        brain?.setScreen(size, isDark: isDark)
    }

    private func touched(_ touch: BoardView.Touch) {
        switch touch {
        case let .down(finger, point, time): brain?.down(finger, point, at: time)
        case let .move(finger, point): brain?.move(finger, point)
        case let .up(finger): brain?.up(finger)
        case .cancel: brain?.cancel()
        case let .bar(index): brain?.tapBar(index)
        case .field: brain?.choose("emoji", 0)
        }
    }
}

extension KeyboardViewController: Phone {
    func edit(deleteBefore: Int, insert: String) {
        let before = textDocumentProxy.documentContextBeforeInput ?? ""
        let hasSelection = textDocumentProxy.selectedText?.isEmpty == false
        let presses = deletions(units: deleteBefore, before: before, hasSelection: hasSelection, isReplacing: !insert.isEmpty)
        for _ in 0 ..< presses { textDocumentProxy.deleteBackward() }
        if !insert.isEmpty { textDocumentProxy.insertText(insert) }
        readSoon()
    }

    func act(_ action: String) {
        switch action {
        case "copy", "cut": copy(removing: action == "cut")
        case "paste": withClipboardText { textDocumentProxy.insertText($0) }
        default: tell("cannotSelect")
        }
        readSoon()
    }

    func vibrate(_ strength: String) { if hasFullAccess { feedback.vibrate(strength) } }
    func click(_ sound: String) { if hasFullAccess { feedback.click(sound) } }

    func paste() {
        withClipboardText { brain?.pasted($0) }
    }

    func moveCursor(_ steps: Int) {
        textDocumentProxy.adjustTextPosition(byCharacterOffset: steps)
        readSoon()
    }

    func enter() {
        textDocumentProxy.insertText("\n")
        // The script believes in a new line, but a search field may only search.
        readSoon()
    }

    func hide() { dismissKeyboard() }
    func switchKeyboard() { advanceToNextInputMode() }
    func keep(_ key: String, _ value: String) { UserDefaults.standard.set(value, forKey: key) }

    func fetchWords(_ downloads: [Download]) {
        let names = downloads.map(\.name)
        // The script is still in the call that asked for the words.
        Task { @MainActor [weak self] in
            guard let self else { return }
            guard hasFullAccess else { brain?.wordsFailed(names, .needsAccess); return }
            do {
                try await Self.words.fetch(downloads)
                brain?.wordsArrived(names)
            } catch {
                brain?.wordsFailed(names, error as? WordStore.Refusal ?? .missing)
            }
        }
    }

    func draw(_ board: Board) {
        boardView.board = board
        height.constant = board.height
        height.isActive = true
        boardTop.constant = board.pageHeight
        show(board.page, on: board)
        show(board.emoji, below: board.stripHeight)
    }

    private func show(_ shown: Page?, on board: Board) {
        guard let shown else {
            page?.host.view.removeFromSuperview()
            page?.host.removeFromParent()
            page = nil
            boardView.layer.maskedCorners = Self.allCorners
            return
        }
        if let page {
            if page.model.page != shown { page.model.page = shown }
            if page.model.sheet != board.sheet { page.model.sheet = board.sheet }
        } else {
            open(shown, on: board)
        }
        if let panel = page?.host.view { place(panel, for: board) }
    }

    private func open(_ shown: Page, on board: Board) {
        let model = PageModel(page: shown, sheet: board.sheet, labels: board.labels, needsAccess: !hasFullAccess, picture: { [unowned self] in picture($0) }) { [weak self] in self?.brain?.choose($0, $1) }
        let host = UIHostingController(rootView: PageView(model: model))
        addChild(host)
        cover(with: host.view)
        host.didMove(toParent: self)
        page = (model, host)
    }

    /// A page with a height stands above the board, and both look like one panel.
    private func place(_ panel: UIView, for board: Board) {
        let isAbove = board.pageHeight > 0
        let height = isAbove ? board.pageHeight : board.height
        panel.frame = CGRect(x: 0, y: 0, width: view.bounds.width, height: height)
        panel.autoresizingMask = .flexibleWidth
        panel.layer.maskedCorners = isAbove ? [.layerMinXMinYCorner, .layerMaxXMinYCorner] : Self.allCorners
        boardView.layer.maskedCorners = isAbove ? [.layerMinXMaxYCorner, .layerMaxXMaxYCorner] : Self.allCorners
    }

    private func show(_ panel: EmojiPanel?, below stripHeight: Double) {
        guard let panel else {
            emojiView?.removeFromSuperview()
            emojiView = nil
            return
        }
        let shown = emojiView ?? openEmoji()
        shown?.frame = CGRect(x: panel.grid.left, y: stripHeight, width: panel.grid.width, height: panel.grid.height)
        shown?.jump(to: panel)
    }

    private func openEmoji() -> EmojiView? {
        guard let brain else { return nil }
        let made = EmojiView(groups: brain.emojiGroups()) { [weak self] action in
            switch action {
            case let .pick(emoji): self?.brain?.pickEmoji(emoji)
            case let .scroll(group): self?.brain?.scrolledTo(group)
            }
        }
        view.addSubview(made)
        emojiView = made
        return made
    }

    private func cover(with panel: UIView) {
        panel.frame = boardView.frame
        panel.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        panel.layer.cornerRadius = BoardView.cornerRadius
        panel.layer.cornerCurve = .continuous
        panel.clipsToBounds = true
        view.addSubview(panel)
    }

    private func copy(removing: Bool) {
        guard hasFullAccess else { return tell("needsAccess") }
        guard let text = textDocumentProxy.selectedText, !text.isEmpty else { return tell("selectFirst") }
        UIPasteboard.general.string = text
        if removing { textDocumentProxy.deleteBackward() }
    }

    private func withClipboardText(_ use: (String) -> Void) {
        guard hasFullAccess else { return tell("needsAccess") }
        guard let text = UIPasteboard.general.string, !text.isEmpty else { return tell("emptyClipboard") }
        use(text)
    }

    private func tell(_ notice: String) { brain?.tell(notice) }
}
