import SwiftUI

extension Color {
    static let accent = Color(light: 0x0B7285, dark: 0x5BD0E0)
    static let board = Color(light: 0xE3EBED, dark: 0x0F1617)
    static let cap = Color(light: 0xFFFFFF, dark: 0x2A3A3E)
    static let specialCap = Color(light: 0xCFE9ED, dark: 0x12393F)
    static let ink = Color(light: 0x11282D, dark: 0xEFFBFD)
    static let onAccent = Color(light: 0xFFFFFF, dark: 0x0F1617)
    /// Smaller texts, darker than the secondary colour of iOS.
    static let quiet = Color(light: 0x4B5D61, dark: 0xB5BFC1)

    private init(light: UInt32, dark: UInt32) {
        self.init(uiColor: UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat(hex >> 16) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
        })
    }
}

/// A small keyboard with its text field that plays a demonstration again and again.
struct DemoBoard: View {
    private static let rowHeight = 46.0
    private static let icons = ["shift": "shift", "backspace": "delete.left", "agent": "sparkles"]

    let guide: Guide
    let demo: Demo
    let isPlaying: Bool
    @State private var start = Date.now
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: !isPlaying || reduceMotion)) { timeline in
            // Without motion the result stands still.
            let elapsed = reduceMotion ? demo.milliseconds - 1 : max(0, timeline.date.timeIntervalSince(start) * 1000)
            let moment = demo.moment(at: elapsed)
            VStack(spacing: 0) {
                field(moment.frame)
                strip(moment.frame)
                board(moment)
            }
        }
        .dynamicTypeSize(.large)
        .background(Color.board)
        .clipShape(.rect(cornerRadius: 22))
        .onChange(of: isPlaying) { start = .now }
    }

    private func field(_ frame: Demo.Frame) -> some View {
        HStack(spacing: 1) {
            Text(frame.text).lineLimit(1).truncationMode(.head)
            Capsule().fill(Color.accent).frame(width: 2, height: 22)
            Spacer(minLength: 0)
        }
        .font(.title3)
        .foregroundStyle(Color.ink)
        .padding(.horizontal, 14)
        .frame(height: 50)
        .background(Color.cap, in: .rect(cornerRadius: 14))
        .padding([.horizontal, .top], 10)
    }

    private func strip(_ frame: Demo.Frame) -> some View {
        HStack(spacing: 6) {
            if frame.notice.isEmpty {
                ForEach(Array(frame.words.prefix(3).enumerated()), id: \.offset) { index, word in
                    let isChosen = index == frame.chosen
                    Text(word)
                        .minimumScaleFactor(0.7)
                        .foregroundStyle(isChosen ? Color.onAccent : Color.ink)
                        .padding(.horizontal, 12)
                        .padding(.vertical, 4)
                        .background(isChosen ? Color.accent : .clear, in: .capsule)
                        .overlay { if index == frame.touched { FingerMark() } }
                }
            } else {
                Text(frame.notice).fontWeight(.medium).foregroundStyle(Color.accent).minimumScaleFactor(0.7)
            }
        }
        .font(.subheadline)
        .lineLimit(1)
        .padding(.horizontal, 10)
        .frame(height: 38)
    }

    private func board(_ moment: Demo.Moment) -> some View {
        GeometryReader { space in
            let (unit, row) = (space.size.width / guide.columns, Self.rowHeight)
            ZStack(alignment: .topLeading) {
                if let panel = moment.frame.panel {
                    PanelView(panel: panel)
                } else {
                    ForEach(guide.keys, id: \.self) { key in
                        cap(key, isUpper: moment.frame.isUpper)
                            .frame(width: key.w * unit - 5, height: row - 7)
                            .offset(x: key.x * unit + 2.5, y: key.y * row + 3.5)
                    }
                }
                if let finger = moment.finger {
                    FingerMark()
                        .position(x: finger.x * unit, y: finger.y * row)
                }
            }
        }
        .frame(height: guide.rows * Self.rowHeight)
        .padding(.horizontal, 5)
        .padding(.bottom, 8)
    }

    private func cap(_ key: Guide.Key, isUpper: Bool) -> some View {
        RoundedRectangle(cornerRadius: 9)
            .fill(key.kind == "letter" || key.kind == "space" ? Color.cap : Color.specialCap)
            .overlay {
                if let icon = Self.icons[key.icon] {
                    Image(systemName: icon)
                } else {
                    Text(isUpper && key.kind == "letter" ? key.label.uppercased() : key.label)
                        .font(key.kind == "letter" ? .body : .footnote).minimumScaleFactor(0.5).lineLimit(1).padding(.horizontal, 2)
                }
            }
            .foregroundStyle(Color.ink)
    }
}

private struct FingerMark: View {
    var body: some View {
        Circle()
            .fill(Color.accent.opacity(0.45))
            .stroke(Color.accent, lineWidth: 2)
            .frame(width: 38, height: 38)
    }
}

/// The emoji or the settings that lie over the keys.
private struct PanelView: View {
    let panel: Demo.Panel

    var body: some View {
        if panel.emoji.isEmpty {
            VStack(alignment: .leading, spacing: 0) {
                Text(panel.title).font(.headline).frame(maxHeight: .infinity)
                ForEach(panel.rows, id: \.self) { row in
                    Divider()
                    HStack {
                        Text(row.title)
                        Spacer()
                        Text(row.value).foregroundStyle(Color.accent)
                    }
                    .font(.footnote)
                    .lineLimit(1)
                    .frame(maxHeight: .infinity)
                }
            }
            .foregroundStyle(Color.ink)
            .padding(.horizontal, 14)
            .background(Color.cap, in: .rect(cornerRadius: 14))
            .padding(.horizontal, 5)
        } else {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 0), count: 8), spacing: 0) {
                ForEach(Array(panel.emoji.enumerated()), id: \.offset) { _, emoji in
                    Text(emoji).font(.title).frame(height: 61)
                }
            }
        }
    }
}
