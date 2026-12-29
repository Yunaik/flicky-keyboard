/// True when the field has text beside the one that iOS shows before the cursor: selected, after the cursor, or on a line that iOS leaves out.
public func hasOtherText(before: String?, selected: String?, after: String?, hasText: Bool) -> Bool {
    let isShown = before?.isEmpty == false
    return [selected, after].contains { $0?.isEmpty == false } || (hasText && !isShown)
}
