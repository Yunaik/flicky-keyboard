import UIKit

/// What kind of text a field wants. Only ordinary text is corrected and learned from.
struct Field: Equatable {
    enum Kind { case text, plain, number }

    let kind: Kind
    let capitalizes: Bool

    private static let numbers: [UIKeyboardType] = [.numberPad, .phonePad, .decimalPad, .numbersAndPunctuation, .asciiCapableNumberPad]
    private static let texts: [UIKeyboardType] = [.default, .asciiCapable, .twitter, .webSearch]

    init(_ traits: UITextInputTraits) {
        let type = traits.keyboardType ?? .default
        // A content type names private values, such as a user name, a card number or a one-time code.
        let isNamed = traits.textContentType.flatMap { $0 } != nil
        let isPrivate = isNamed || traits.isSecureTextEntry == true || traits.autocorrectionType == .no
        capitalizes = (traits.autocapitalizationType ?? .sentences) != UITextAutocapitalizationType.none
        if Self.numbers.contains(type) {
            kind = .number
        } else {
            kind = Self.texts.contains(type) && !isPrivate ? .text : .plain
        }
    }
}
