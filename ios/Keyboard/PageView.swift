import SwiftUI

/// Keeps the list and its place while the page changes.
final class PageModel: ObservableObject {
    @Published var page: Page
    let labels: Board.Labels
    let needsAccess: Bool
    let picture: (String) -> Picture
    let choose: (String, Int) -> Void

    init(page: Page, labels: Board.Labels, needsAccess: Bool, picture: @escaping (String) -> Picture, choose: @escaping (String, Int) -> Void) {
        self.page = page
        self.labels = labels
        self.needsAccess = needsAccess
        self.picture = picture
        self.choose = choose
    }
}

/// A page of settings, statistics or words.
struct PageView: View {
    @ObservedObject var model: PageModel

    var body: some View {
        VStack(spacing: 0) {
            ZStack {
                Text(model.page.title).font(.headline)
                HStack {
                    Spacer()
                    Button(model.labels.done) { model.choose(model.page.back, 0) }.fontWeight(.semibold)
                }
            }
            .padding(.horizontal, 20)
            .frame(height: 48)
            List {
                if model.needsAccess {
                    Text(model.labels.needsAccess).font(.footnote)
                }
                ForEach(Array(model.page.sections.enumerated()), id: \.offset) { _, section in
                    Section(section.title) {
                        if !section.bars.isEmpty { BarsView(bars: section.bars) }
                        ForEach(section.rows) { row in RowView(row: row, labels: model.labels, picture: model.picture) { model.choose(row.id, $0) } }
                    }
                }
            }
            .listStyle(.insetGrouped)
            .environment(\.defaultMinListRowHeight, 40)
            .id(model.page.title)
        }
        .background(Color(.systemGroupedBackground))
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
                    .foregroundStyle(Color.accentColor)
                    .background(Color.accentColor.opacity(0.14), in: .rect(cornerRadius: 9))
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
                Text(row.hint).font(.footnote).foregroundStyle(Color.secondary).fixedSize(horizontal: false, vertical: true)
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
                if row.pictures.isEmpty { ChoiceView(row: row, choose: choose) } else { PicturesView(row: row, picture: picture, choose: choose) }
            }
        case .info:
            LabeledContent(row.title, value: row.value)
        case .open:
            Button { choose(0) } label: {
                HStack {
                    Text(row.title).foregroundStyle(Color.primary)
                    Spacer()
                    Text(row.value).foregroundStyle(Color.secondary)
                    Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.secondary)
                }
            }
        case .word:
            Button { choose(0) } label: {
                HStack {
                    Text(row.title).foregroundStyle(Color.primary)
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
                    .background(isChosen ? Color.accentColor : Color(.tertiarySystemFill), in: .rect(cornerRadius: 12))
                    .foregroundStyle(isChosen ? Color.white : Color.primary)
                }
                .accessibilityLabel(row.options[index])
                .accessibilityAddTraits(isChosen ? .isSelected : [])
            }
        }
        .buttonStyle(.plain)
    }
}

/// Short options share one line; longer ones scroll sideways.
private struct ChoiceView: View {
    private static let mostLetters = 26
    let row: Page.Row
    let choose: (Int) -> Void

    var body: some View {
        if row.options.joined().count <= Self.mostLetters {
            Picker(row.title, selection: Binding(get: { row.options.firstIndex(of: row.value) ?? 0 }, set: choose)) {
                ForEach(row.options.indices, id: \.self) { Text(row.options[$0]).tag($0) }
            }
            .pickerStyle(.segmented)
            .labelsHidden()
        } else {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(row.options.indices, id: \.self) { index in
                        let isChosen = row.options[index] == row.value
                        Button(row.options[index]) { choose(index) }
                            .font(.subheadline)
                            .padding(.horizontal, 14)
                            .padding(.vertical, 7)
                            .background(isChosen ? Color.accentColor : Color(.tertiarySystemFill), in: Capsule())
                            .foregroundStyle(isChosen ? Color.white : Color.primary)
                            .accessibilityAddTraits(isChosen ? .isSelected : [])
                    }
                }
            }
            .buttonStyle(.plain)
        }
    }
}

private struct BarsView: View {
    private static let height = 64.0
    let bars: [Page.Bar]

    var body: some View {
        let most = max(1, bars.map(\.value).max() ?? 1)
        HStack(alignment: .bottom, spacing: 8) {
            ForEach(bars.indices, id: \.self) { index in
                VStack(spacing: 3) {
                    Text(bars[index].value, format: .number.notation(.compactName)).font(.caption2)
                    RoundedRectangle(cornerRadius: 4)
                        .fill(index == bars.count - 1 ? Color.accentColor : Color.accentColor.opacity(0.45))
                        .frame(height: max(3, Self.height * Double(bars[index].value) / Double(most)))
                    Text(bars[index].label).font(.caption2).foregroundStyle(Color.secondary)
                }
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .combine)
            }
        }
        .padding(.vertical, 4)
    }
}
