import CoreGraphics
import Foundation

/// The shapes of one of the app's SVG files, which use rect, circle and path with absolute M, L, H, V, Q, T, C and Z.
public final class Picture: NSObject, XMLParserDelegate {
    public private(set) var size = CGSize.zero
    public private(set) var shapes: [(path: CGPath, fill: String, opacity: Double)] = []

    public init(contentsOf file: URL) throws {
        super.init()
        let parser = XMLParser(data: try Data(contentsOf: file))
        parser.delegate = self
        guard parser.parse(), size.width > 0 else { throw CocoaError(.fileReadCorruptFile) }
    }

    public func parser(_: XMLParser, didStartElement name: String, namespaceURI _: String?, qualifiedName _: String?,
                       attributes: [String: String]) {
        let number = { (key: String) in Double(attributes[key] ?? "") ?? 0 }
        let add = { (path: CGPath) in self.shapes.append((path, attributes["fill"] ?? "#000000", Double(attributes["fill-opacity"] ?? "") ?? 1)) }
        switch name {
        case "svg": size = CGSize(width: number("width"), height: number("height"))
        case "rect": add(CGPath(rect: CGRect(x: number("x"), y: number("y"), width: number("width"), height: number("height")), transform: nil))
        case "circle":
            let r = number("r")
            add(CGPath(ellipseIn: CGRect(x: number("cx") - r, y: number("cy") - r, width: 2 * r, height: 2 * r), transform: nil))
        case "path": add(Self.path(attributes["d"] ?? ""))
        default: preconditionFailure("\(name) is not supported")
        }
    }

    /// Fills a rectangle; ink replaces the colours of the file.
    public func draw(in context: CGContext, filling frame: CGRect, ink: CGColor?) {
        let scale = max(frame.width / size.width, frame.height / size.height)
        context.saveGState()
        context.clip(to: frame)
        context.translateBy(x: frame.midX - size.width * scale / 2, y: frame.maxY - size.height * scale)
        context.scaleBy(x: scale, y: scale)
        for shape in shapes {
            guard let fill = ink ?? colour(shape.fill) else { continue }
            context.setFillColor(fill.copy(alpha: fill.alpha * shape.opacity) ?? fill)
            context.addPath(shape.path)
            // The icons cut holes with a second outline.
            context.fillPath(using: ink == nil ? .winding : .evenOdd)
        }
        context.restoreGState()
    }

    private static func path(_ text: String) -> CGPath {
        let path = CGMutablePath()
        let scanner = Scanner(string: text)
        scanner.charactersToBeSkipped = CharacterSet(charactersIn: " ,\n")
        var control = CGPoint.zero
        let number = { () -> CGFloat in
            guard let value = scanner.scanDouble() else { preconditionFailure("\(text) lacks a number") }
            return value
        }
        let point = { () -> CGPoint in let x = number(); return CGPoint(x: x, y: number()) }
        while let command = scanner.scanCharacter() {
            let at = path.isEmpty ? .zero : path.currentPoint
            switch command {
            case "M": path.move(to: point())
            case "L": path.addLine(to: point())
            case "H": path.addLine(to: CGPoint(x: number(), y: at.y))
            case "V": path.addLine(to: CGPoint(x: at.x, y: number()))
            case "Q":
                control = point()
                path.addQuadCurve(to: point(), control: control)
            case "T":
                control = CGPoint(x: 2 * at.x - control.x, y: 2 * at.y - control.y)
                path.addQuadCurve(to: point(), control: control)
            case "C":
                let (first, second) = (point(), point())
                path.addCurve(to: point(), control1: first, control2: second)
            case "Z": path.closeSubpath()
            default: preconditionFailure("\(command) in \(text) is not supported")
            }
        }
        return path
    }
}
