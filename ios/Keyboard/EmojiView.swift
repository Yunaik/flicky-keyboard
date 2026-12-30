import UIKit

/// All emoji in one scrolling grid, the last used ones first; the keys around it belong to the board.
final class EmojiView: UICollectionView {
    enum Action {
        case pick(String), scroll(Int)
    }

    private static let cellSize = 46.0
    private static let pauseBetweenGroups = 10.0
    private let groups: [EmojiGroup]
    private let react: (Action) -> Void
    private var jumps = 0

    init(groups: [EmojiGroup], react: @escaping (Action) -> Void) {
        self.groups = groups
        self.react = react
        let layout = UICollectionViewFlowLayout()
        layout.minimumInteritemSpacing = 0
        layout.minimumLineSpacing = 0
        super.init(frame: .zero, collectionViewLayout: layout)
        backgroundColor = .clear
        showsVerticalScrollIndicator = false
        // The system would blur the emoji at the top. Xcode 16 does not know this effect, and apps built with it do not get it.
        #if compiler(>=6.2)
        if #available(iOS 26, *) { topEdgeEffect.isHidden = true }
        #endif
        isPrefetchingEnabled = false
        dataSource = self
        delegate = self
        register(EmojiCell.self, forCellWithReuseIdentifier: EmojiCell.name)
    }

    @available(*, unavailable)
    required init?(coder _: NSCoder) { fatalError("made in code only") }

    override var frame: CGRect {
        didSet { if frame.width != oldValue.width { collectionViewLayout.invalidateLayout() } }
    }

    /// Scrolls to the group whose key was tapped since the last call.
    func jump(to panel: EmojiPanel) {
        guard panel.jumps != jumps else { return }
        jumps = panel.jumps
        layoutIfNeeded()
        guard !groups[panel.group].emojis.isEmpty, let place = layoutAttributesForItem(at: IndexPath(item: 0, section: panel.group)) else { return }
        setContentOffset(CGPoint(x: 0, y: min(max(0, contentSize.height - bounds.height), place.frame.minY)), animated: false)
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

    func collectionView(_ view: UICollectionView, layout _: UICollectionViewLayout, sizeForItemAt _: IndexPath) -> CGSize {
        let columns = max(1, (view.bounds.width / Self.cellSize).rounded())
        // Rounding down keeps the last column in its row.
        return CGSize(width: (view.bounds.width / columns * 100).rounded(.down) / 100, height: Self.cellSize)
    }

    func collectionView(_: UICollectionView, layout _: UICollectionViewLayout, insetForSectionAt section: Int) -> UIEdgeInsets {
        UIEdgeInsets(top: 0, left: 0, bottom: groups[section].emojis.isEmpty ? 0 : Self.pauseBetweenGroups, right: 0)
    }

    func collectionView(_: UICollectionView, didSelectItemAt path: IndexPath) { react(.pick(groups[path.section].emojis[path.item])) }

    func scrollViewDidScroll(_: UIScrollView) {
        let top = CGPoint(x: Self.cellSize / 2, y: contentOffset.y + Self.cellSize / 2)
        if let path = indexPathForItem(at: top) { react(.scroll(path.section)) }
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
