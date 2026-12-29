import Foundation
import Testing
@testable import FlickyGuide

@Suite struct GuideTests {
    private static let file = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appending(path: "../../entry/src/main/resources/rawfile/guide.json")

    @Test func thePhoneLanguagePicksTheGuide() throws {
        #expect(try Guide.load(from: Self.file, language: "pt-BR").texts.skip == "Pular")
        #expect(try Guide.load(from: Self.file, language: "ja").texts.skip == "Skip")
    }

    @Test func theFeedbackLinkOpensTheFormWithTheVersionAndTheSystem() throws {
        let link = try Guide.load(from: Self.file, language: "en").feedbackLink(version: "0.1.0", system: "iOS 27.3 & more")
        let parts = try #require(URLComponents(url: link, resolvingAgainstBaseURL: false))
        #expect(parts.host == "github.com")
        #expect(parts.path == "/Yunaik/flicky-keyboard/issues/new")
        #expect(parts.queryItems == [URLQueryItem(name: "template", value: "feedback.yml"), URLQueryItem(name: "about", value: "Flicky 0.1.0, iOS 27.3 & more")])
    }

    @Test func everyDemonstrationEndsWithTheFingerAway() throws {
        for language in ["en", "de", "nl", "fr", "it", "es", "pt"] {
            let guide = try Guide.load(from: Self.file, language: language)
            #expect(guide.tour.count == 6)
            for step in guide.tour {
                let end = step.demo.moment(at: step.demo.milliseconds - 1)
                #expect(end.finger == nil)
                #expect(end.frame.at == step.demo.frames.last?.at)
            }
        }
    }

    @Test func theFingerSlidesBetweenFramesAndTheDemonstrationRepeats() throws {
        let frames = [(0, -1), (100, 2), (200, 4), (300, -1)].map { at, x in
            #"{"at":\#(at),"text":"","x":\#(x),"y":\#(x),"words":[],"chosen":-1,"touched":-1,"notice":"","isUpper":false,"panel":null}"#
        }
        let demo = try JSONDecoder().decode(Demo.self, from: Data(#"{"milliseconds":400,"frames":[\#(frames.joined(separator: ","))]}"#.utf8))
        #expect([50, 100, 150, 250, 350, 550].map { demo.moment(at: $0).finger?.x } == [nil, 2, 3, 4, nil, 3])
    }
}
