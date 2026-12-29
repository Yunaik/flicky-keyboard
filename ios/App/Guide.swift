import Foundation

/// What the app shows for one language; scripts/build-guide.ts writes the file.
struct Guide: Decodable {
    struct Line: Decodable, Hashable {
        let title: String
        let body: String
    }

    struct Gesture: Decodable, Hashable {
        let sign: String
        let title: String
        let body: String
    }

    struct GestureGroup: Decodable, Hashable {
        let title: String
        let lines: [Gesture]
    }

    struct SetUp: Decodable {
        let steps: [String]
        let button: String
        let access: String
    }

    struct Feedback: Decodable {
        let title: String
        let send, star: Line
    }

    struct Texts: Decodable {
        let tagline, watchTour, skip, next, start, demo: String
        let setUp, isOn, isOnHint: String
        let iphone: SetUp
        let feedback: Feedback
        let tryIt, tryHint: String
        let gestures: [GestureGroup]
        let privacy, licence, showLicences: String
    }

    struct Key: Decodable, Hashable {
        let label, icon, kind: String
        let x, y, w: Double
    }

    struct Step: Decodable, Identifiable {
        let id, title, body: String
        let demo: Demo
    }

    /// The address of the source code, where users star the project and report problems.
    let repository: URL
    let texts: Texts
    let columns, rows: Double
    let keys: [Key]
    let tour: [Step]

    /// A new issue with the form of .github/ISSUE_TEMPLATE/feedback.yml; the user sees the version and the system before sending.
    func feedbackLink(version: String, system: String) -> URL {
        repository.appending(path: "issues/new").appending(queryItems: [
            URLQueryItem(name: "template", value: "feedback.yml"),
            URLQueryItem(name: "about", value: "Flicky \(version), \(system)"),
        ])
    }

    static func load(from url: URL, language: String) throws -> Guide {
        let guides = try JSONDecoder().decode([String: Guide].self, from: Data(contentsOf: url))
        guard let guide = guides[String(language.prefix(2))] ?? guides["en"] else { throw CocoaError(.fileReadCorruptFile) }
        return guide
    }
}

/// Gestures that the real keyboard answered, with everything that was visible.
struct Demo: Decodable {
    struct Row: Decodable, Hashable {
        let title, value: String
    }

    struct Panel: Decodable {
        let title: String
        let rows: [Row]
        let emoji: [String]
    }

    struct Frame: Decodable {
        let at: Double
        let text: String
        let x, y: Double
        let words: [String]
        let chosen: Int
        /// The word under the finger, or -1.
        let touched: Int
        let notice: String
        let isUpper: Bool
        let panel: Panel?
    }

    struct Moment {
        let frame: Frame
        /// In columns and rows of the board.
        let finger: CGPoint?
    }

    let milliseconds: Double
    let frames: [Frame]

    /// The demonstration repeats without end.
    func moment(at elapsed: Double) -> Moment {
        let time = elapsed.truncatingRemainder(dividingBy: milliseconds)
        let index = frames.lastIndex { $0.at <= time } ?? 0
        let frame = frames[index]
        guard frame.x >= 0 else { return Moment(frame: frame, finger: nil) }
        guard index + 1 < frames.count, frames[index + 1].x >= 0 else { return Moment(frame: frame, finger: CGPoint(x: frame.x, y: frame.y)) }
        let next = frames[index + 1]
        let part = (time - frame.at) / (next.at - frame.at)
        return Moment(frame: frame, finger: CGPoint(x: frame.x + (next.x - frame.x) * part, y: frame.y + (next.y - frame.y) * part))
    }
}
