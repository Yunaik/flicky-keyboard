import CoreGraphics

/// Reads "#RRGGBB" and "rgba(r, g, b, a)"; empty text means that nothing is drawn.
public func colour(_ text: String) -> CGColor? {
    if text.isEmpty { return nil }
    if text.hasPrefix("#"), text.count == 7, let value = Int(text.dropFirst(), radix: 16) {
        let part = { (shift: Int) in CGFloat(value >> shift & 0xFF) / 255 }
        return CGColor(srgbRed: part(16), green: part(8), blue: part(0), alpha: 1)
    }
    let parts = text.split(whereSeparator: { !"0123456789.".contains($0) }).compactMap { Double($0) }
    precondition(text.hasPrefix("rgba(") && parts.count == 4, "\(text) is not a colour")
    return CGColor(srgbRed: parts[0] / 255, green: parts[1] / 255, blue: parts[2] / 255, alpha: parts[3])
}
