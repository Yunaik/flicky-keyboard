import UIKit

/// The text field of another app, as iOS shows it to a keyboard.
final class FakeField: NSObject, UITextDocumentProxy {
    var text = ""
    var selectedText: String?
    var moves: [Int] = []
    var keyboardType = UIKeyboardType.default
    var keyboardAppearance = UIKeyboardAppearance.default
    var autocorrectionType = UITextAutocorrectionType.default
    var autocapitalizationType = UITextAutocapitalizationType.sentences
    var isSecureTextEntry = false
    var textContentType: UITextContentType!
    var documentContextBeforeInput: String? { text.isEmpty ? nil : text }
    let documentContextAfterInput: String? = nil
    let documentInputMode: UITextInputMode? = nil
    let documentIdentifier = UUID()
    var hasText: Bool { !text.isEmpty }

    func insertText(_ new: String) {
        removeSelection()
        text += new
    }

    func deleteBackward() {
        if !removeSelection(), !text.isEmpty { text.removeLast() }
    }

    func adjustTextPosition(byCharacterOffset offset: Int) { moves.append(offset) }
    func setMarkedText(_: String, selectedRange _: NSRange) {}
    func unmarkText() {}

    @discardableResult private func removeSelection() -> Bool {
        guard let selectedText else { return false }
        text.removeLast(selectedText.count)
        self.selectedText = nil
        return true
    }
}

final class FakeTouch: UITouch {
    var place: CGPoint
    init(_ place: CGPoint) { self.place = place }
    override func location(in _: UIView?) -> CGPoint { place }
    override var timestamp: TimeInterval { ProcessInfo.processInfo.systemUptime }
}

/// The keyboard with a field, Full Access and the system calls of the test.
final class TestKeyboard: KeyboardViewController {
    let field = FakeField()
    var access = true
    var calls: [String] = []
    override var textDocumentProxy: UITextDocumentProxy { field }
    override var hasFullAccess: Bool { access }
    override var resources: Bundle {
        Bundle.main.builtInPlugInsURL.flatMap { Bundle(url: $0.appending(path: "FlickyKeyboard.appex")) } ?? .main
    }
    override func dismissKeyboard() { calls.append("hide") }
    override func advanceToNextInputMode() { calls.append("next") }
}
