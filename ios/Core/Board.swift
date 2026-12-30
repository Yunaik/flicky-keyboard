import Foundation

/// What the shared controller wants on the screen; `View` in controller.ts describes the fields.
@dynamicMemberLookup
public struct Board: Equatable {
    public struct Palette: Decodable, Equatable {
        public let board: [String]
        public let backdrop, band, pressed, ink, quiet, edge: String
        public let shade, gap, radius, depth: Double
    }

    public struct Key: Decodable, Equatable {
        public let kind, label: String
        public let x, y, w: Double
    }

    public struct Layout: Decodable, Equatable {
        public let columns, rows: Double
        public let keys: [Key]
    }

    public struct Face: Decodable, Equatable {
        /// `name` is empty for a key that VoiceOver must not read out.
        public let label, name, icon, ink, color: String
        public let size: Double
    }

    public struct Options: Decodable, Equatable {
        public let words: [String]
        public let index: Int
    }

    /// One place of the strip; `Place` in bar.ts describes the fields.
    public struct Place: Decodable, Equatable {
        public let text, name, icon, ink, color, fill: String
        public let size, share: Double
        public let isChosen, hasRoom: Bool
    }

    /// The colours of the pages; `Sheet` in theme.ts describes the fields.
    public struct Sheet: Decodable, Equatable {
        public let isDark: Bool
        public let ground, card, ink, quiet, chip, accent, onAccent: String
    }

    public struct PopUp: Decodable, Equatable {
        public let label: String
        public let left, top, width, height: Double
    }

    /// The action button at the right end of the strip.
    public struct Action: Decodable, Equatable {
        public let face: Face
        public let width: Double
        public let isPressed: Bool

        /// A pressed button has the colours of a pressed key.
        public func ink(in palette: Palette) -> String { isPressed ? palette.ink : face.ink }
    }

    /// The field at the top of the strip; the found emoji are below it.
    public struct Search: Decodable, Equatable {
        public let text: String
        public let height: Double
    }

    /// What the views of iOS say in the user's language.
    public struct Labels: Decodable, Equatable {
        public let done, search, forget, needsAccess: String
    }

    /// The parts that change with most touches.
    public struct Surface: Decodable, Equatable {
        /// The index of the touched key, or -1.
        public let pressed: Int
        public let options: Options
        public let notice: String
        public let bar: [Place]
        public let sheet: Sheet
        public let popUp: PopUp?
        public let left, right, stripHeight, boardHeight, lift: Double
        public let bandRow: Int
        public let action: Action?
        /// Covers the strip and the keys.
        public let page: Page?
        /// The height of the page when it stands above the strip, or 0.
        public let pageHeight: Double
        public let emoji: EmojiPanel?
        public let search: Search?
        public let labels: Labels
    }

    /// The parts that the script leaves out while they stay the same.
    private struct Steady: Decodable {
        let palette: Palette?
        let layout: Layout?
        let faces: [Face]?
    }

    public let palette: Palette
    public let layout: Layout
    public let faces: [Face]
    public let surface: Surface

    /// Reads what the script draws after the previous board.
    init(_ view: Data, after previous: Board?) throws {
        let steady = try JSONDecoder().decode(Steady.self, from: view)
        guard let palette = steady.palette ?? previous?.palette, let layout = steady.layout ?? previous?.layout,
              let faces = steady.faces ?? previous?.faces
        else { throw Brain.ScriptError(message: "the first board is not complete") }
        (self.palette, self.layout, self.faces) = (palette, layout, faces)
        surface = try JSONDecoder().decode(Surface.self, from: view)
    }

    public subscript<Value>(dynamicMember part: KeyPath<Surface, Value>) -> Value { surface[keyPath: part] }

    /// The part of the strip for words, beside the action button.
    public func wordsWidth(_ width: Double) -> Double { width - (surface.action?.width ?? 0) }

    public var height: Double { surface.stripHeight + surface.boardHeight + surface.lift }

    /// The place of a key below the strip.
    public func frame(of key: Key, width: Double) -> CGRect {
        let unit = (width - surface.left - surface.right) / layout.columns
        let row = surface.boardHeight / layout.rows
        return CGRect(x: surface.left + key.x * unit, y: surface.stripHeight + key.y * row, width: key.w * unit, height: row)
            .insetBy(dx: palette.gap, dy: palette.gap)
    }

    /// True when only the highlight, the pop-up or the strip differs.
    public func hasSameKeys(as other: Board) -> Bool {
        (palette, layout, faces) == (other.palette, other.layout, other.faces)
            && hasSamePlaces(as: other) && self.bandRow == other.bandRow
    }

    /// True when the same layout has its keys in the same frames.
    public func hasSamePlaces(as other: Board) -> Bool {
        [self.left, self.right, self.stripHeight, self.boardHeight, self.lift] == [other.left, other.right, other.stripHeight, other.boardHeight, other.lift]
    }
}
