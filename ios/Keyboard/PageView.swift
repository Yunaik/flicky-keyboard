import SwiftUI

/// Keeps the list and its place while the page changes.
final class PageModel: ObservableObject {
    @Published var page: Page
    @Published var sheet: Board.Sheet
    let labels: Board.Labels
    let needsAccess: Bool
    let picture: (String) -> Picture
    let choose: (String, Int) -> Void

    init(page: Page, sheet: Board.Sheet, labels: Board.Labels, needsAccess: Bool, picture: @escaping (String) -> Picture, choose: @escaping (String, Int) -> Void) {
        self.page = page
        self.sheet = sheet
        self.labels = labels
        self.needsAccess = needsAccess
        self.picture = picture
        self.choose = choose
    }
}

/// A colour of the script; empty text draws nothing.
private func tone(_ text: String) -> Color { colour(text).map { Color(cgColor: $0) } ?? .clear }

/// A page of settings, statistics, themes or words, in the colours of the keyboard.
struct PageView: View {
    @ObservedObject var model: PageModel

    var body: some View {
        let sheet = model.sheet
        VStack(spacing: 0) {
            header
            List {
                if model.needsAccess {
                    Text(model.labels.needsAccess).font(.footnote).foregroundStyle(tone(sheet.quiet)).listRowBackground(tone(sheet.card))
                }
                ForEach(Array(model.page.sections.enumerated()), id: \.offset) { _, section in
                    Section {
                        if !section.bars.isEmpty { BarsView(bars: section.bars, sheet: sheet).listRowBackground(tone(sheet.card)) }
                        ForEach(section.rows) { row in
                            RowView(row: row, labels: model.labels, sheet: sheet, picture: model.picture) { model.choose(row.id, $0) }.listRowBackground(tone(sheet.card))
                        }
                        if let tiles = section.tiles { TilesView(tiles: tiles, sheet: sheet) { model.choose($0, 0) }.listRowBackground(Color.clear).listRowInsets(EdgeInsets()) }
                    } header: {
                        if !section.title.isEmpty { Text(section.title).foregroundStyle(tone(sheet.quiet)) }
                    }
                }
            }
            .listStyle(.insetGrouped)
            .scrollContentBackground(.hidden)
            .contentMargins(.top, 4, for: .scrollContent)
            .environment(\.defaultMinListRowHeight, 40)
            .id("\(model.page.title) \(model.page.tabs?.chosen ?? 0)")
        }
        .foregroundStyle(tone(sheet.ink))
        .tint(tone(sheet.accent))
        .background(tone(sheet.ground))
        .environment(\.colorScheme, sheet.isDark ? .dark : .light)
    }

    /// The parts of the page stand in the place of its title.
    private var header: some View {
        HStack(spacing: 0) {
            if let tabs = model.page.tabs {
                TabsView(tabs: tabs, sheet: model.sheet) { model.choose("tab", $0) }
            } else {
                Text(model.page.title).font(.headline).frame(maxWidth: .infinity).padding(.leading, 76)
            }
            Button(model.labels.done) { model.choose(model.page.back, 0) }.fontWeight(.semibold).foregroundStyle(tone(model.sheet.accent))
                .frame(minWidth: 76, minHeight: 44)
        }
        .frame(height: 48)
    }
}

private struct TabsView: View {
    let tabs: Page.Tabs
    let sheet: Board.Sheet
    let choose: (Int) -> Void

    var body: some View {
        ScrollViewReader { reader in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 4) {
                    ForEach(tabs.names.indices, id: \.self) { index in
                        let isChosen = index == tabs.chosen
                        Button { choose(index) } label: {
                            Text(tabs.names[index]).font(.subheadline).foregroundStyle(tone(isChosen ? sheet.ink : sheet.quiet))
                                .padding(.horizontal, 13).frame(minHeight: 36)
                                .background(isChosen ? tone(sheet.ink).opacity(0.13) : .clear, in: Capsule())
                                .frame(minHeight: 44).contentShape(.rect)
                        }
                        .accessibilityAddTraits(isChosen ? .isSelected : [])
                        .id(index)
                    }
                }
                .padding(.horizontal, 12)
            }
            .buttonStyle(.plain)
            .onAppear { reader.scrollTo(tabs.chosen, anchor: .center) }
            .onChange(of: tabs.chosen) { reader.scrollTo(tabs.chosen, anchor: .center) }
        }
    }
}

/// A picture of the keyboard in the colour of the text around it.
private struct IconView: View {
    let picture: Picture

    var body: some View {
        Rectangle()
            .mask {
                Canvas { context, size in
                    context.withCGContext { picture.draw(in: $0, filling: CGRect(origin: .zero, size: size), ink: CGColor(gray: 0, alpha: 1)) }
                }
            }
            .accessibilityHidden(true)
    }
}

private struct RowView: View {
    let row: Page.Row
    let labels: Board.Labels
    let sheet: Board.Sheet
    let picture: (String) -> Picture
    let choose: (Int) -> Void

    var body: some View {
        if row.icon.isEmpty {
            explained
        } else {
            HStack(alignment: .top, spacing: 12) {
                IconView(picture: picture(row.icon))
                    .frame(width: 20, height: 20)
                    .frame(width: 32, height: 32)
                    .foregroundStyle(tone(sheet.accent))
                    .background(tone(sheet.accent).opacity(0.14), in: .rect(cornerRadius: 9))
                explained.frame(minHeight: 32)
            }
        }
    }

    @ViewBuilder private var explained: some View {
        if row.hint.isEmpty {
            content
        } else {
            VStack(alignment: .leading, spacing: 6) {
                content
                Text(row.hint).font(.footnote).foregroundStyle(tone(sheet.quiet)).fixedSize(horizontal: false, vertical: true)
            }
            .padding(.vertical, 2)
        }
    }

    @ViewBuilder private var content: some View {
        switch row.kind {
        case .toggle:
            Toggle(row.title, isOn: Binding(get: { row.value == row.options.last }, set: { choose($0 ? 1 : 0) }))
        case .choice:
            VStack(alignment: .leading, spacing: 8) {
                Text(row.title)
                if row.pictures.isEmpty { ChoiceView(row: row, sheet: sheet, choose: choose) }
                else { PicturesView(row: row, sheet: sheet, picture: picture, choose: choose) }
            }
        case .info:
            LabeledContent(row.title) { Text(row.value).foregroundStyle(tone(sheet.quiet)) }
        case .open:
            Button { choose(0) } label: {
                HStack {
                    Text(row.title).foregroundStyle(tone(sheet.ink))
                    Spacer()
                    Text(row.value).foregroundStyle(tone(sheet.quiet))
                    Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(tone(sheet.quiet))
                }
            }
        case .word:
            Button { choose(0) } label: {
                HStack {
                    Text(row.title).foregroundStyle(tone(sheet.ink))
                    Spacer()
                    Image(systemName: "minus.circle.fill").foregroundStyle(Color.red)
                }
            }
            .accessibilityHint(labels.forget)
        }
    }
}

/// A tile for each option.
private struct PicturesView: View {
    private static let mostColumns = 5
    let row: Page.Row
    let sheet: Board.Sheet
    let picture: (String) -> Picture
    let choose: (Int) -> Void

    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: min(Self.mostColumns, row.options.count)), spacing: 6) {
            ForEach(row.options.indices, id: \.self) { index in
                let isChosen = row.options[index] == row.value
                Button { choose(index) } label: {
                    VStack(spacing: 4) {
                        IconView(picture: picture(row.pictures[index])).frame(width: 22, height: 22)
                        Text(row.options[index]).font(.caption2).lineLimit(1).minimumScaleFactor(0.7)
                    }
                    .frame(maxWidth: .infinity, minHeight: 54)
                    .padding(.horizontal, 2)
                    .background(tone(isChosen ? sheet.accent : sheet.chip), in: .rect(cornerRadius: 12))
                    .foregroundStyle(tone(isChosen ? sheet.onAccent : sheet.ink))
                }
                .accessibilityLabel(row.options[index])
                .accessibilityAddTraits(isChosen ? .isSelected : [])
            }
        }
        .buttonStyle(.plain)
    }
}

/// Options in one line that scrolls sideways when they are longer.
private struct ChoiceView: View {
    let row: Page.Row
    let sheet: Board.Sheet
    let choose: (Int) -> Void

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(row.options.indices, id: \.self) { index in
                    let isChosen = row.options[index] == row.value
                    Button { choose(index) } label: {
                        Text(row.options[index]).font(.subheadline).foregroundStyle(tone(isChosen ? sheet.onAccent : sheet.ink))
                            .padding(.horizontal, 14).frame(minHeight: 36)
                            .background(tone(isChosen ? sheet.accent : sheet.chip), in: Capsule())
                    }
                    .accessibilityAddTraits(isChosen ? .isSelected : [])
                }
            }
        }
        .buttonStyle(.plain)
    }
}

/// The themes as pictures; a tap chooses one.
private struct TilesView: View {
    let tiles: [Page.Tile]
    let sheet: Board.Sheet
    let choose: (String) -> Void

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 12)], spacing: 14) {
            ForEach(tiles) { tile in
                Button { choose(tile.id) } label: {
                    VStack(spacing: 6) {
                        TilePicture(tile: tile)
                            .frame(height: 66)
                            .clipShape(.rect(cornerRadius: 10))
                            .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(tone(sheet.ink).opacity(0.2)) }
                            .padding(5)
                            .overlay { if tile.isChosen { RoundedRectangle(cornerRadius: 15).strokeBorder(tone(sheet.accent), lineWidth: 3) } }
                        Text(tile.title).font(.footnote).fontWeight(tile.isChosen ? .semibold : .regular).foregroundStyle(tone(sheet.ink)).lineLimit(1)
                    }
                }
                .accessibilityAddTraits(tile.isChosen ? .isSelected : [])
            }
        }
        .buttonStyle(.plain)
        .padding(.vertical, 4)
    }
}

/// The keys of a theme; one without key shapes shows its letters.
private struct TilePicture: View {
    /// Widths in keys, from the first row to the last; the last key of the last row is the action button.
    private static let rows: [[Double]] = [Array(repeating: 1, count: 10), Array(repeating: 1, count: 9), Array(repeating: 1, count: 9), [1, 6, 2]]
    let tile: Page.Tile

    var body: some View {
        Canvas { context, size in
            let ground = Gradient(colors: tile.board.map(tone))
            context.fill(Path(CGRect(origin: .zero, size: size)), with: .linearGradient(ground, startPoint: .zero, endPoint: CGPoint(x: 0, y: size.height)))
            let (unit, height) = ((size.width - 12) / 10, (size.height - 14) / Double(Self.rows.count))
            for (row, widths) in Self.rows.enumerated() {
                var x = (size.width - widths.reduce(0, +) * unit) / 2
                for (at, width) in widths.enumerated() {
                    let isSide = row > 1 && (at == 0 || at == widths.count - 1)
                    let color = row == 3 && at == 2 ? tile.accent : isSide ? tile.special : tile.key
                    let frame = CGRect(x: x + 1, y: 7 + Double(row) * height + 1.5, width: width * unit - 2, height: height - 3)
                    if color.isEmpty { context.fill(Path(CGRect(x: frame.midX - 1, y: frame.midY - 2.5, width: 2, height: 5)), with: .color(tone(tile.ink))) }
                    else { context.fill(Path(roundedRect: frame, cornerRadius: min(5, tile.radius / 3)), with: .color(tone(color))) }
                    x += width * unit
                }
            }
        }
        .accessibilityHidden(true)
    }
}

private struct BarsView: View {
    private static let height = 64.0
    let bars: [Page.Bar]
    let sheet: Board.Sheet

    var body: some View {
        let most = max(1, bars.map(\.value).max() ?? 1)
        HStack(alignment: .bottom, spacing: 8) {
            ForEach(bars.indices, id: \.self) { index in
                VStack(spacing: 3) {
                    Text(bars[index].value, format: .number.notation(.compactName)).font(.caption2)
                    RoundedRectangle(cornerRadius: 4)
                        .fill(tone(sheet.accent).opacity(index == bars.count - 1 ? 1 : 0.45))
                        .frame(height: max(3, Self.height * Double(bars[index].value) / Double(most)))
                    Text(bars[index].label).font(.caption2).foregroundStyle(tone(sheet.quiet))
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .combine)
            }
        }
        .padding(.vertical, 4)
    }
}
