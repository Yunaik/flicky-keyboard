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
    }

    public struct Bar: Decodable, Equatable {
        public let label: String
        public let value: Int
    }

    public struct Section: Decodable, Equatable {
        public let title: String
        public let bars: [Bar]
        public let rows: [Row]
    }

    public let title, back: String
    public let sections: [Section]
}

public struct EmojiPanel: Decodable, Equatable {
    public let recent: [String]
    public let skinTone: Int
}

public struct EmojiGroup: Decodable, Equatable {
    public let name, icon: String
    public let emojis: [String]
    /// The same emoji in the user's skin tone.
    public let shown: [String]
}
