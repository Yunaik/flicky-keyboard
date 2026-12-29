import UIKit

/// A search field, all emoji in one scrolling grid, and below it ABC, a tab for each group and backspace.
final class EmojiView: UIView {
    enum Choice {
        case emoji(String), letters, search, delete
    }

    private static let barHeight = 44.0
    private static let cellSize = 46.0
    private static let fieldHeight = 36.0
    /// One picture for each group, the last used emoji first.
    private static let icons = ["clock", "face.smiling", "pawprint", "fork.knife", "soccerball", "car", "lightbulb", "heart", "flag"]
    private static let headerHeight = 28.0
    private static let repeatDelay = 0.4
    private static let repeatPause = 0.09
    private let groups: [EmojiGroup]
    private let labels: Board.Labels
    private let react: (Choice) -> Void
    private let grid: UICollectionView
    private let tabs = UIStackView()
    private var deleting: Timer?

    init(groups: [EmojiGroup], labels: Board.Labels, react: @escaping (Choice) -> Void) {
        self.groups = groups
        self.labels = labels
        self.react = react
        let layout = UICollectionViewFlowLayout()
        layout.minimumInteritemSpacing = 0
        layout.minimumLineSpacing = 0
        layout.sectionHeadersPinToVisibleBounds = true
        grid = UICollectionView(frame: .zero, collectionViewLayout: layout)
        super.init(frame: .zero)
        backgroundColor = .secondarySystemBackground
        grid.backgroundColor = .clear
        // The system would blur the heading at the top. Xcode 16 does not know this effect, and apps built with it do not get it.
        #if compiler(>=6.2)
        if #available(iOS 26, *) { grid.topEdgeEffect.isHidden = true }
        #endif
        grid.isPrefetchingEnabled = false
        grid.dataSource = self
        grid.delegate = self
        grid.register(EmojiCell.self, forCellWithReuseIdentifier: EmojiCell.name)
        grid.register(HeaderView.self, forSupplementaryViewOfKind: UICollectionView.elementKindSectionHeader, withReuseIdentifier: HeaderView.name)
        arrange(bar())
        mark(0)
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) { fatalError("made in code only") }

    override func willMove(toWindow window: UIWindow?) {
        super.willMove(toWindow: window)
        if window == nil { deleting?.invalidate() }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        grid.collectionViewLayout.invalidateLayout()
    }

    private func arrange(_ bar: UIView) {
        let field = searchField()
        for view in [field, grid, bar] {
            view.translatesAutoresizingMaskIntoConstraints = false
            addSubview(view)
            view.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 6).isActive = true
            view.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -6).isActive = true
        }
        NSLayoutConstraint.activate([
            field.topAnchor.constraint(equalTo: topAnchor, constant: 8), field.heightAnchor.constraint(equalToConstant: Self.fieldHeight),
            grid.topAnchor.constraint(equalTo: field.bottomAnchor, constant: 4), grid.bottomAnchor.constraint(equalTo: bar.topAnchor),
            bar.bottomAnchor.constraint(equalTo: bottomAnchor), bar.heightAnchor.constraint(equalToConstant: Self.barHeight),
        ])
    }

    /// Looks like a text field; the letters for it are on the board, which a tap opens.
    private func searchField() -> UIView {
        var look = UIButton.Configuration.filled()
        look.title = labels.search
        look.image = UIImage(systemName: "magnifyingglass", withConfiguration: UIImage.SymbolConfiguration(pointSize: 14))
        look.imagePadding = 6
        look.baseBackgroundColor = .tertiarySystemFill
        look.baseForegroundColor = .secondaryLabel
        look.background.cornerRadius = 10
        let field = UIButton(configuration: look, primaryAction: UIAction { [weak self] _ in self?.react(.search) })
        field.contentHorizontalAlignment = .leading
        return field
    }

    private func bar() -> UIView {
        for (index, group) in groups.enumerated() {
            let tab = button("", group.name) { [weak self] in self?.scroll(to: index) }
            tab.setImage(UIImage(systemName: Self.icons[index], withConfiguration: UIImage.SymbolConfiguration(pointSize: 16)), for: .normal)
            tab.layer.cornerRadius = 10
            tabs.addArrangedSubview(tab)
        }
        tabs.distribution = .fillEqually
        let letters = button("ABC", labels.letters) { [weak self] in self?.react(.letters) }
        let delete = button("", labels.remove) {}
        delete.setImage(UIImage(systemName: "delete.left"), for: .normal)
        delete.addAction(UIAction { [weak self] _ in self?.startDeleting() }, for: .touchDown)
        delete.addAction(UIAction { [weak self] _ in self?.deleting?.invalidate() }, for: [.touchUpInside, .touchUpOutside, .touchCancel])
        for side in [letters, delete] { side.widthAnchor.constraint(equalToConstant: 48).isActive = true }
        return UIStackView(arrangedSubviews: [letters, tabs, delete])
    }

    private func button(_ title: String, _ label: String, _ tapped: @escaping () -> Void) -> UIButton {
        let button = UIButton(type: .system, primaryAction: UIAction(title: title) { _ in tapped() })
        button.titleLabel?.font = .systemFont(ofSize: 17)
        button.tintColor = .label
        button.accessibilityLabel = label
        return button
    }

    private func startDeleting() {
        react(.delete)
        deleting?.invalidate()
        let timer = Timer(fire: Date(timeIntervalSinceNow: Self.repeatDelay), interval: Self.repeatPause, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated { self?.react(.delete) }
        }
        RunLoop.main.add(timer, forMode: .common)
        deleting = timer
    }

    private func scroll(to group: Int) {
        let first = IndexPath(item: 0, section: group)
        guard !groups[group].emojis.isEmpty, let place = grid.layoutAttributesForItem(at: first) else { return }
        let lowest = max(0, grid.contentSize.height - grid.bounds.height)
        grid.setContentOffset(CGPoint(x: 0, y: min(lowest, place.frame.minY - Self.headerHeight)), animated: false)
        mark(group)
    }

    private func mark(_ group: Int) {
        for (index, tab) in tabs.arrangedSubviews.enumerated() { 
            tab.backgroundColor = index == group ? .tertiarySystemFill : .clear
            tab.tintColor = index == group ? .label : .secondaryLabel
        }
    }
}

extension EmojiView: UICollectionViewDataSource, UICollectionViewDelegateFlowLayout {
    func numberOfSections(in _: UICollectionView) -> Int { groups.count }

    func collectionView(_: UICollectionView, numberOfItemsInSection section: Int) -> Int { groups[section].emojis.count }

    func collectionView(_ view: UICollectionView, cellForItemAt path: IndexPath) -> UICollectionViewCell {
        let cell = view.dequeueReusableCell(withReuseIdentifier: EmojiCell.name, for: path)
        (cell as? EmojiCell)?.show(groups[path.section].shown[path.item])
        return cell
    }

    func collectionView(_ view: UICollectionView, viewForSupplementaryElementOfKind kind: String, at path: IndexPath) -> UICollectionReusableView {
        let header = view.dequeueReusableSupplementaryView(ofKind: kind, withReuseIdentifier: HeaderView.name, for: path)
        (header as? HeaderView)?.label.text = groups[path.section].name
        return header
    }

    func collectionView(_ view: UICollectionView, layout _: UICollectionViewLayout, sizeForItemAt _: IndexPath) -> CGSize {
        let columns = max(1, (view.bounds.width / Self.cellSize).rounded())
        // Rounding down keeps the last column in its row.
        return CGSize(width: (view.bounds.width / columns * 100).rounded(.down) / 100, height: Self.cellSize)
    }

    func collectionView(_ view: UICollectionView, layout _: UICollectionViewLayout, referenceSizeForHeaderInSection section: Int) -> CGSize {
        CGSize(width: view.bounds.width, height: groups[section].emojis.isEmpty ? 0 : Self.headerHeight)
    }

    func collectionView(_: UICollectionView, didSelectItemAt path: IndexPath) { react(.emoji(groups[path.section].emojis[path.item])) }

    func scrollViewDidScroll(_: UIScrollView) {
        guard grid.isDragging || grid.isDecelerating else { return }
        let top = CGPoint(x: grid.bounds.midX, y: grid.contentOffset.y + Self.headerHeight + Self.cellSize / 2)
        if let path = grid.indexPathForItem(at: top) { mark(path.section) }
    }
}

private final class EmojiCell: UICollectionViewCell {
    static let name = "emoji"
    private static let font = UIFont.systemFont(ofSize: 33)
    private let picture = UIImageView()

    override var isHighlighted: Bool {
        didSet { contentView.backgroundColor = isHighlighted ? .tertiarySystemFill : .clear }
    }

    override init(frame: CGRect) {
        super.init(frame: frame)
        contentView.layer.cornerRadius = 8
        picture.contentMode = .center
        picture.frame = contentView.bounds
        picture.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        contentView.addSubview(picture)
        isAccessibilityElement = true
        accessibilityTraits = .button
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) { fatalError("made in code only") }

    func show(_ emoji: String) {
        accessibilityLabel = emoji
        let text = NSAttributedString(string: emoji, attributes: [.font: Self.font])
        let format = UIGraphicsImageRendererFormat()
        // The system keeps each drawn emoji forever: 16 KB at this scale, 48 KB at 3. iOS limits the memory of keyboards.
        format.scale = 2
        picture.image = UIGraphicsImageRenderer(size: text.size(), format: format).image { _ in text.draw(at: .zero) }
    }
}

private final class HeaderView: UICollectionReusableView {
    static let name = "header"
    let label = UILabel()

    override init(frame: CGRect) {
        super.init(frame: frame)
        backgroundColor = .secondarySystemBackground
        label.font = .systemFont(ofSize: 13, weight: .semibold)
        label.textColor = .secondaryLabel
        label.frame = bounds.insetBy(dx: 8, dy: 0)
        label.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        addSubview(label)
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) { fatalError("made in code only") }
}
