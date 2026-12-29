import CryptoKit
import FlickyCore
import Foundation
import Testing

struct WordStoreTests {
    private let folder = FileManager.default.temporaryDirectory.appending(path: "words-\(UUID().uuidString)")
    private let content = Data("words".utf8)

    private func download(_ stored: String, bytes: Int? = nil, of data: Data? = nil) -> Download {
        let sum = SHA256.hash(data: data ?? content).map { String(format: "%02x", $0) }.joined()
        return Download(name: "tr.dict", stored: stored, address: "https://example.com/tr.dict", bytes: bytes ?? content.count, sha256: sum)
    }

    @Test func keepsTheExpectedFileAndRemovesTheOneOfAnEarlierVersion() throws {
        defer { try? FileManager.default.removeItem(at: folder) }
        let store = WordStore(folder: folder)
        #expect(store.place(of: "1-tr.dict") == nil)
        try store.keep(content, as: download("1-tr.dict"))
        try store.keep(content, as: download("2-tr.dict"))
        #expect(store.place(of: "1-tr.dict") == nil)
        #expect(try Data(contentsOf: #require(store.place(of: "2-tr.dict"))) == content)
    }

    @Test func refusesAnotherSizeOrContent() {
        let store = WordStore(folder: folder)
        #expect(throws: WordStore.Refusal.self) { try store.keep(content, as: download("1-tr.dict", bytes: 4)) }
        #expect(throws: WordStore.Refusal.self) { try store.keep(content, as: download("1-tr.dict", of: Data("other".utf8))) }
        #expect(store.place(of: "1-tr.dict") == nil)
    }

    @Test func aServerThatDoesNotAnswerIsAProblemWithTheConnection() async {
        let download = Download(name: "a", stored: "a", address: "https://localhost:1/a", bytes: 1, sha256: "")
        await #expect(throws: WordStore.Refusal.offline) { try await WordStore(folder: folder).fetch([download]) }
    }

    @Test func aFileThatTheServerDoesNotHaveIsNotFound() async {
        URLProtocol.registerClass(EmptyServer.self)
        defer { URLProtocol.unregisterClass(EmptyServer.self) }
        let download = Download(name: "a", stored: "a", address: "https://\(EmptyServer.host)/a", bytes: 1, sha256: "")
        await #expect(throws: WordStore.Refusal.notFound) { try await WordStore(folder: folder).fetch([download]) }
    }
}

/// Answers 404 to every request.
private final class EmptyServer: URLProtocol {
    static let host = "empty.invalid"

    override class func canInit(with request: URLRequest) -> Bool { request.url?.host() == host }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        guard let url = request.url, let response = HTTPURLResponse(url: url, statusCode: 404, httpVersion: nil, headerFields: nil) else { return }
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}
}
