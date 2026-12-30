import SwiftUI

/// One page for each function, with a demonstration.
struct TourView: View {
    let guide: Guide
    let finish: () -> Void
    @State private var page = 0

    private var isLast: Bool { page == guide.tour.count - 1 }

    var body: some View {
        VStack(spacing: 12) {
            HStack {
                Spacer()
                Button(guide.texts.skip, action: finish).opacity(isLast ? 0 : 1).disabled(isLast)
            }
            .padding(.horizontal, 24)
            .frame(height: 44)
            TabView(selection: $page) {
                ForEach(Array(guide.tour.enumerated()), id: \.element.id) { index, step in
                    ScrollView { content(step, isPlaying: index == page) }
                        .scrollBounceBehavior(.basedOnSize)
                        .tag(index)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            dots
            Button {
                if isLast { finish() } else { withAnimation { page += 1 } }
            } label: {
                Text(isLast ? guide.texts.start : guide.texts.next).primaryLabel()
            }
            .padding(.horizontal, 24)
            .padding(.bottom, 12)
        }
        .tint(Color.accent)
        .background(Color(.systemBackground))
    }

    private var dots: some View {
        HStack(spacing: 7) {
            ForEach(guide.tour.indices, id: \.self) { index in
                Capsule()
                    .fill(index == page ? Color.accent : Color(.systemFill))
                    .frame(width: index == page ? 22 : 7, height: 7)
            }
        }
        .accessibilityElement()
        .accessibilityLabel("\(page + 1) / \(guide.tour.count)")
        .padding(.vertical, 8)
    }

    private func content(_ step: Guide.Step, isPlaying: Bool) -> some View {
        VStack(spacing: 28) {
            DemoBoard(guide: guide, demo: step.demo, isPlaying: isPlaying)
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(guide.texts.demo): \(step.title)")
            VStack(spacing: 10) {
                Text(step.title).font(.title.bold()).accessibilityAddTraits(.isHeader)
                Text(step.body).font(.body).foregroundStyle(Color.quiet)
            }
            .multilineTextAlignment(.center)
            .padding(.horizontal, 8)
        }
        .frame(maxWidth: 480)
        .padding(.horizontal, 20)
        .padding(.top, 8)
        .frame(maxWidth: .infinity)
    }
}

extension View {
    /// The look of the most important button of a screen.
    func primaryLabel() -> some View {
        font(.headline)
            .foregroundStyle(Color.onAccent)
            .frame(maxWidth: 480, minHeight: 52)
            .background(Color.accent, in: .rect(cornerRadius: 16))
    }
}
