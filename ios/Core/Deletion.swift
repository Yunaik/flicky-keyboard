/// How often to press delete to remove this many UTF-16 units; iOS removes a character, one of its marks or the whole selection each time.
public func deletions(units: Int, before text: String, hasSelection: Bool, isReplacing: Bool) -> Int {
    guard units > 0 else { return 0 }
    if hasSelection, !isReplacing { return 1 }
    let known = min(units, text.utf16.count)
    let start = text.utf16.index(text.endIndex, offsetBy: -known)
    let presses = String(decoding: text.utf16[start...], as: UTF16.self).reduce(0) { $0 + pressesToDelete($1) }
    // Text that iOS does not show is counted in units.
    return presses + units - known + (hasSelection ? 1 : 0)
}

private func pressesToDelete(_ character: Character) -> Int {
    1 + character.unicodeScalars.dropFirst().filter(isDeletedAlone).count
}

/// Marks from Hebrew to Limbu and the non-joiner of Persian take their own press; accents, Hangul and emoji parts go with the letter.
private func isDeletedAlone(_ part: Unicode.Scalar) -> Bool {
    switch part.value {
    case 0x591 ... 0x10FF, 0x1200 ... 0x193B, 0x200C: true
    default: false
    }
}
