import StoreKit
import SwiftUI

/// Setting up, trying out and looking up the gestures.
struct HomeView: View {
    private static let keyboard = "app.flicky.keyboard.keys"
    private static let rating = Rating(store: .standard)
    private static let pauseBeforeRating = Duration.seconds(3)
    private static let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "?"

    /// scripts/build-licences.ts writes the file.
    private static let licences: String = {
        guard let url = Bundle.main.url(forResource: "licences", withExtension: "txt"), let text = try? String(contentsOf: url, encoding: .utf8)
        else { fatalError("licences.txt is not in the app") }
        return text
    }()

    let guide: Guide
    /// False while the tour covers this view.
    let isShown: Bool
    let watchTour: () -> Void
    @State private var text = ""
    @State private var isOn = false
    /// The user has written in the field and left it.
    @State private var hasTried = false
    /// Where the view is scrolled to, in coarse steps.
    @State private var place = 0.0
    @FocusState private var isTrying: Bool
    @Environment(\.openURL) private var openURL
    @Environment(\.requestReview) private var requestReview
    @Environment(\.scenePhase) private var scenePhase

    private var texts: Guide.Texts { guide.texts }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                header
                VStack(spacing: 10) {
                    allow
                    choose
                }
                ForEach(texts.gestures, id: \.self) { group in
                    section(group.title) { gestures(group.lines) }
                }
                section(texts.feedback.title) { feedback }
                footer
            }
            .frame(maxWidth: 560)
            .padding(20)
            .frame(maxWidth: .infinity)
            .background { scrolling }
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Color(.systemGroupedBackground))
        .tint(Color.accent)
        .onChange(of: scenePhase, initial: true) {
            isOn = UserDefaults.standard.stringArray(forKey: "AppleKeyboards")?.contains(Self.keyboard) ?? false
            if scenePhase == .active { Self.rating.opened(at: .now) }
        }
        .onChange(of: isInFront) { hasTried = false }
        .onChange(of: isTrying) { hasTried = isInFront && !isTrying && !text.isEmpty }
        .task(id: restingPlace) { await askForRating() }
    }

    private var isInFront: Bool { isShown && scenePhase == .active }

    /// The place where the user rests after a try, or nothing.
    private var restingPlace: Double? { isOn && hasTried && isInFront ? place : nil }

    private var scrolling: some View {
        GeometryReader { content in
            let step = (content.frame(in: .scrollView).minY / 20).rounded()
            Color.clear.onChange(of: step, initial: true) { place = step }
        }
    }

    /// Asks once the user has tried the keyboard and then neither scrolls nor leaves for a moment; each of these ends the task.
    private func askForRating() async {
        guard restingPlace != nil, (try? await Task.sleep(for: Self.pauseBeforeRating)) != nil else { return }
        guard Self.rating.isDue(at: .now, version: Self.version) else { return }
        Self.rating.asked(at: .now, version: Self.version)
        requestReview()
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 4) {
                Text(verbatim: "Flicky").font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
                Text(texts.tagline).font(.title3).foregroundStyle(Color.quiet)
            }
            Button(action: watchTour) {
                Label(texts.watchTour, systemImage: "play.circle.fill").font(.headline)
            }
        }
        .padding(.top, 12)
    }

    private var allow: some View {
        step(1, title: isOn ? texts.isOn : texts.setUp, isDone: isOn) {
            if !isOn {
                ForEach(texts.iphone.steps.prefix(2), id: \.self) { Text($0) }
                Button {
                    if let settings = URL(string: UIApplication.openSettingsURLString) { openURL(settings) }
                } label: {
                    Text(texts.iphone.button).primaryLabel()
                }
            }
            Text(texts.iphone.access).font(.footnote).foregroundStyle(Color.quiet)
        }
    }

    private var choose: some View {
        step(2, title: texts.tryIt, isDone: false) {
            Text(isOn ? texts.isOnHint : texts.iphone.steps.last ?? "").foregroundStyle(Color.quiet)
            TextField(texts.tryHint, text: $text, axis: .vertical).focused($isTrying).lineLimit(3...).font(.title3).padding(14)
                .background(Color(.systemGroupedBackground), in: .rect(cornerRadius: 14))
        }
    }

    /// The number turns into a tick once the step is done.
    private func step(_ number: Int, title: String, isDone: Bool, @ViewBuilder content: () -> some View) -> some View {
        card {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 12) {
                    Group {
                        if isDone { Image(systemName: "checkmark") } else { Text("\(number)") }
                    }
                    .font(.subheadline.bold()).foregroundStyle(Color.onAccent).frame(width: 30, height: 30).background(Color.accent, in: .circle)
                    Text(title).font(.title3.bold()).accessibilityAddTraits(.isHeader)
                }
                content()
            }
            .padding(16)
        }
    }

    private var feedback: some View {
        VStack(spacing: 0) {
            leave(texts.feedback.send, icon: "text.bubble", to: guide.feedbackLink(version: Self.version, system: "iOS \(UIDevice.current.systemVersion)"))
            Divider().padding(.leading, 74)
            leave(texts.feedback.star, icon: "star", to: guide.repository)
        }
    }

    /// A row that opens the browser.
    private func leave(_ line: Guide.Line, icon: String, to address: URL) -> some View {
        Link(destination: address) {
            HStack(spacing: 14) {
                Image(systemName: icon).font(.headline).foregroundStyle(Color.accent)
                    .frame(width: 44, height: 40).background(Color.specialCap, in: .rect(cornerRadius: 10))
                    .accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 3) {
                    Text(line.title).font(.headline).foregroundStyle(Color.primary)
                    Text(line.body).font(.subheadline).foregroundStyle(Color.quiet)
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                Image(systemName: "arrow.up.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.quiet).accessibilityHidden(true)
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 12)
            .contentShape(.rect)
        }
    }

    private func gestures(_ lines: [Guide.Gesture]) -> some View {
        VStack(spacing: 0) {
            ForEach(lines, id: \.self) { line in
                if line != lines.first { Divider().padding(.leading, 74) }
                HStack(alignment: .top, spacing: 14) {
                    Text(line.sign).font(.headline).foregroundStyle(Color.accent)
                        .frame(width: 44, height: 40).background(Color.specialCap, in: .rect(cornerRadius: 10))
                        .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 3) {
                        Text(line.title).font(.headline)
                        Text(line.body).font(.subheadline).foregroundStyle(Color.quiet)
                    }
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
                .accessibilityElement(children: .combine)
            }
        }
    }

    private var footer: some View {
        VStack(alignment: .leading, spacing: 10) {
            Label(texts.privacy, systemImage: "lock.fill")
            Text(texts.licence)
            DisclosureGroup(texts.showLicences) {
                Text(verbatim: Self.licences).frame(maxWidth: .infinity, alignment: .leading).padding(.top, 8)
            }
        }
        .font(.footnote)
        .foregroundStyle(Color.quiet)
        .padding(.horizontal, 4)
    }

    private func section(_ title: String, @ViewBuilder content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(.title2.bold()).accessibilityAddTraits(.isHeader)
            card(content: content)
        }
    }

    private func card(@ViewBuilder content: () -> some View) -> some View {
        content()
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color(.secondarySystemGroupedBackground), in: .rect(cornerRadius: 20))
    }
}
