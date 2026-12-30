import UIKit

/// Draws the board and passes every touch to the script.
final class BoardView: UIView {
    enum Touch {
        case down(Int, CGPoint, TimeInterval)
        case move(Int, CGPoint)
        case up(Int)
        case cancel
        case bar(Int)
        case field
    }

    static let cornerRadius = 18.0
    var board: Board? { didSet { boardChanged(from: oldValue) } }
    private let keys: KeysView
    private let overlay: OverlayView
    private let react: (Touch) -> Void
    private var fingers: [UITouch: Int] = [:]
    private var lastFinger = 0

    init(picture: @escaping (String) -> Picture, react: @escaping (Touch) -> Void) {
        keys = KeysView(picture: picture)
        overlay = OverlayView(picture: picture)
        self.react = react
        super.init(frame: .zero)
        isMultipleTouchEnabled = true
        // Newer systems put the keyboard into a panel with round corners.
        layer.cornerRadius = Self.cornerRadius
        layer.cornerCurve = .continuous
        clipsToBounds = true
        for view in [keys, overlay] {
            view.isUserInteractionEnabled = false
            view.contentMode = .redraw
            view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            addSubview(view)
        }
        overlay.isOpaque = false
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) { fatalError("made in code only") }

    /// Most touches change only the overlay.
    private func boardChanged(from old: Board?) {
        guard let board, board != old else { return }
        overlay.board = board
        if old.map(board.hasSameKeys) != true {
            keys.board = board
        }
        // The same elements stay while only the colours change, or VoiceOver would lose its place.
        if board.emoji == nil {
            accessibilityElements = nil
        } else if old?.emoji == nil || old?.layout != board.layout || old.map(board.hasSamePlaces) != true {
            accessibilityElements = zip(board.layout.keys, board.faces).map { element(for: $0, $1, on: board) }
        }
        for (key, element) in zip(board.layout.keys, accessibilityElements as? [UIAccessibilityElement] ?? []) {
            element.accessibilityTraits = key.kind == "emojiGroup" && key.label == board.emoji.map { "\($0.group)" } ? [.button, .selected] : .button
        }
    }

    /// Lets VoiceOver name and press a key; it presses in the middle of the frame.
    private func element(for key: Board.Key, _ face: Board.Face, on board: Board) -> UIAccessibilityElement {
        let element = UIAccessibilityElement(accessibilityContainer: self)
        element.accessibilityLabel = face.label
        element.accessibilityFrameInContainerSpace = board.frame(of: key, width: bounds.width)
        return element
    }

    override func touchesBegan(_ touches: Set<UITouch>, with _: UIEvent?) {
        guard let board else { return }
        for touch in touches.sorted(by: { $0.timestamp < $1.timestamp }) {
            let point = touch.location(in: self)
            let wordsWidth = board.wordsWidth(bounds.width)
            if let search = board.search, point.y < search.height {
                react(.field)
            } else if point.y < board.stripHeight, point.x < wordsWidth {
                let words = board.notice.isEmpty ? board.options.words.count : 0
                if words > 0 { react(.bar(min(words - 1, max(0, Int(point.x / wordsWidth * CGFloat(words)))))) }
            } else {
                lastFinger += 1
                fingers[touch] = lastFinger
                react(.down(lastFinger, place(of: touch), touch.timestamp))
            }
        }
    }

    override func touchesMoved(_ touches: Set<UITouch>, with _: UIEvent?) {
        for touch in touches {
            if let finger = fingers[touch] { react(.move(finger, place(of: touch))) }
        }
    }

    override func touchesEnded(_ touches: Set<UITouch>, with _: UIEvent?) {
        for touch in touches {
            if let finger = fingers.removeValue(forKey: touch) { react(.up(finger)) }
        }
    }

    override func touchesCancelled(_: Set<UITouch>, with _: UIEvent?) {
        fingers = [:]
        react(.cancel)
    }

    private func place(of touch: UITouch) -> CGPoint {
        let point = touch.location(in: self)
        return CGPoint(x: point.x, y: point.y - (board?.stripHeight ?? 0))
    }
}

/// The background and the keys.
private final class KeysView: UIView {
    var board: Board? { didSet { setNeedsDisplay() } }
    private let picture: (String) -> Picture

    init(picture: @escaping (String) -> Picture) {
        self.picture = picture
        super.init(frame: .zero)
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) { fatalError("made in code only") }

    override func draw(_: CGRect) {
        guard let board, let context = UIGraphicsGetCurrentContext() else { return }
        drawBackground(board, in: context)
        for (key, face) in zip(board.layout.keys, board.faces) {
            let frame = board.frame(of: key, width: bounds.width)
            drawShape(face, board.palette, frame, in: context)
            guard let ink = colour(face.ink) else { continue }
            drawFace(face, ink: ink, in: frame, context, picture)
        }
    }

    private func drawBackground(_ board: Board, in context: CGContext) {
        let palette = board.palette
        let colours = palette.board.compactMap(colour) as CFArray
        if let gradient = CGGradient(colorsSpace: nil, colors: colours, locations: nil) {
            context.drawLinearGradient(gradient, start: .zero, end: CGPoint(x: 0, y: bounds.height), options: [])
        }
        // The photo theme keeps its gradient, because this app stores no photo.
        if !palette.backdrop.isEmpty, palette.backdrop != "photo" {
            picture(palette.backdrop).draw(in: context, filling: bounds, ink: nil)
        }
        context.setFillColor(CGColor(gray: 0, alpha: palette.shade))
        context.fill(bounds)
        if board.layout.rows > 2, board.bandRow >= 0, let band = colour(palette.band) {
            let row = board.boardHeight / board.layout.rows
            context.setFillColor(band)
            context.fill(CGRect(x: 0, y: board.stripHeight + row * Double(board.bandRow), width: bounds.width, height: row))
        }
    }

    /// The edge is a larger shape behind the key; depth makes it thicker at the bottom.
    private func drawShape(_ face: Board.Face, _ palette: Board.Palette, _ frame: CGRect, in context: CGContext) {
        guard let fill = colour(face.color) else { return }
        var inner = frame
        if let edge = colour(palette.edge) {
            fillRounded(frame, palette.radius, edge, in: context)
            let bottom = max(1, palette.depth)
            inner = CGRect(x: frame.minX + 1, y: frame.minY + 1, width: frame.width - 2, height: frame.height - 1 - bottom)
        }
        fillRounded(inner, palette.radius, fill, in: context)
    }
}

/// The strip above the keys, the touched key and the letter above the finger.
private final class OverlayView: UIView {
    private static let actionIconSize = 20.0
    var board: Board? { didSet { setNeedsDisplay() } }
    private let picture: (String) -> Picture

    init(picture: @escaping (String) -> Picture) {
        self.picture = picture
        super.init(frame: .zero)
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) { fatalError("made in code only") }

    override func draw(_: CGRect) {
        guard let board, let context = UIGraphicsGetCurrentContext(), let ink = colour(board.palette.ink),
              let quiet = colour(board.palette.quiet), let pressed = colour(board.palette.pressed) else { return }
        drawStrip(board, ink: ink, quiet: quiet)
        if let action = board.action { drawAction(action, board, pressed: pressed, in: context) }
        if board.pressed >= 0 {
            let (key, face) = (board.layout.keys[board.pressed], board.faces[board.pressed])
            let frame = board.frame(of: key, width: bounds.width)
            fillRounded(frame, board.palette.radius, pressed, in: context)
            drawFace(face, ink: ink, in: frame, context, picture)
        }
        if let popUp = board.popUp {
            let frame = CGRect(x: popUp.left, y: popUp.top + board.stripHeight, width: popUp.width, height: popUp.height)
            context.saveGState()
            context.setShadow(offset: CGSize(width: 0, height: 2), blur: 8, color: CGColor(gray: 0, alpha: 0.25))
            fillRounded(frame, 10, pressed, in: context)
            context.restoreGState()
            drawText(popUp.label, size: 28, ink: ink, in: frame)
        }
    }

    private func drawAction(_ action: Board.Action, _ board: Board, pressed: CGColor, in context: CGContext) {
        let frame = CGRect(x: bounds.width - action.width, y: 0, width: action.width, height: board.stripHeight).insetBy(dx: 4, dy: 2)
        if let fill = action.isPressed ? pressed : colour(action.face.color) { fillRounded(frame, frame.height / 2, fill, in: context) }
        guard let ink = colour(action.ink(in: board.palette)) else { return }
        if action.face.icon.isEmpty {
            drawText(action.face.label, size: action.face.size, ink: ink, in: frame)
        } else {
            let side = Self.actionIconSize
            let place = CGRect(x: frame.midX - side / 2, y: frame.midY - side / 2, width: side, height: side)
            picture(action.face.icon).draw(in: context, filling: place, ink: ink)
        }
    }

    private func drawField(_ search: Board.Search, hint: String, ink: CGColor, quiet: CGColor) {
        guard let context = UIGraphicsGetCurrentContext() else { return }
        let frame = CGRect(x: 0, y: 0, width: bounds.width, height: search.height).insetBy(dx: 10, dy: 4)
        fillRounded(frame, 10, quiet.copy(alpha: 0.16) ?? quiet, in: context)
        let hasText = !search.text.isEmpty
        drawText(hasText ? search.text + "|" : hint, size: 16, ink: hasText ? ink : quiet, in: frame.insetBy(dx: 34, dy: 0))
        drawText("✕", size: 15, ink: quiet, in: CGRect(x: frame.maxX - 34, y: frame.minY, width: 34, height: frame.height))
    }

    private func drawStrip(_ board: Board, ink: CGColor, quiet: CGColor) {
        let top = board.search?.height ?? 0
        if let search = board.search { drawField(search, hint: board.labels.search, ink: ink, quiet: quiet) }
        let strip = CGRect(x: 0, y: top, width: board.wordsWidth(bounds.width), height: board.stripHeight - top)
        if !board.notice.isEmpty {
            drawText(board.notice, size: 14, ink: quiet, in: strip)
            return
        }
        let width = strip.width / CGFloat(max(1, board.options.words.count))
        for (index, word) in board.options.words.enumerated() {
            let isChosen = index == board.options.index
            let place = CGRect(x: CGFloat(index) * width, y: strip.minY, width: width, height: strip.height)
            drawText(word, size: board.search == nil ? fittingSize(word, in: width) : 30, weight: isChosen ? .medium : .regular, ink: isChosen ? ink : quiet, in: place)
        }
    }
}

private func fillRounded(_ frame: CGRect, _ radius: Double, _ fill: CGColor, in context: CGContext) {
    context.setFillColor(fill)
    context.addPath(UIBezierPath(roundedRect: frame, cornerRadius: radius).cgPath)
    context.fillPath()
}

/// The label or icon of a key.
private func drawFace(_ face: Board.Face, ink: CGColor, in frame: CGRect, _ context: CGContext, _ picture: (String) -> Picture) {
    guard !face.icon.isEmpty else { return drawText(face.label, size: face.size, ink: ink, in: frame) }
    let side = 22.0
    let place = CGRect(x: frame.midX - side / 2, y: frame.midY - side / 2, width: side, height: side)
    picture(face.icon).draw(in: context, filling: place, ink: ink)
}

/// The size of a word in the bar; the name of a correction may need smaller letters to fit.
private func fittingSize(_ text: String, in width: Double) -> Double {
    let natural = (text as NSString).size(withAttributes: [.font: UIFont.systemFont(ofSize: 16, weight: .medium)]).width
    return natural <= width ? 16 : max(10, 16 * width / natural)
}

/// One line in the middle of a frame; a long text ends with dots.
private func drawText(_ text: String, size: Double, weight: UIFont.Weight = .regular, ink: CGColor, in frame: CGRect) {
    let style = NSMutableParagraphStyle()
    style.alignment = .center
    style.lineBreakMode = .byTruncatingTail
    let font = UIFont.systemFont(ofSize: size, weight: weight)
    let place = CGRect(x: frame.minX, y: frame.midY - font.lineHeight / 2, width: frame.width, height: font.lineHeight)
    (text as NSString).draw(in: place, withAttributes: [.font: font, .foregroundColor: UIColor(cgColor: ink), .paragraphStyle: style])
}
