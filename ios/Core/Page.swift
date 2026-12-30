/// A scrolling page in place of the keys; `Page` in page.ts describes the fields.
public struct Page: Decodable, Equatable {
    public struct Row: Decodable, Equatable, Identifiable {
        public enum Kind: String, Decodable {
            case toggle = "switch"
            case choice, open, info, word
        }

        public let id, title, value: String
        /// What the row does, or an empty text.
        public let hint: String
        public let kind: Kind
        public let options: [String]
        /// The name of a picture, or an empty text.
        public let icon: String
        /// One for each option, or none.
        public let pictures: [String]
    }

    public struct Bar: Decodable, Equatable {
        public let label: String
        public let value: Int
    }

    /// A theme as a small picture of its keys.
    public struct Tile: Decodable, Equatable, Identifiable {
        public let id, title: String
        public let isChosen: Bool
        public let board: [String]
        public let key, special, accent, ink: String
        public let radius: Double
    }

    public struct Tabs: Decodable, Equatable {
        public let names: [String]
        public let chosen: Int
    }

    public struct Section: Decodable, Equatable {
        public let title: String
        public let bars: [Bar]
        public let rows: [Row]
        public let tiles: [Tile]?
    }

    public let title, back: String
    public let sections: [Section]
    public let tabs: Tabs?
}

public struct EmojiPanel: Decodable, Equatable {
    /// The place for the emoji, below the strip.
    public struct Grid: Decodable, Equatable {
        public let left, width, height: Double
    }

    public let group, jumps: Int
    public let grid: Grid
}

public struct EmojiGroup: Decodable, Equatable {
    public let name: String
    public let emojis: [String]
    /// The same emoji in the user's skin tone.
    public let shown: [String]
}
