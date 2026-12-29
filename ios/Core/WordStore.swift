import CryptoKit
import Foundation

/// A file with words to fetch; `Download` in downloads.ts describes it.
public struct Download: Decodable, Sendable {
    public let name: String
    /// The name on the phone, which changes with the content.
    public let stored: String
    public let address: String
    public let bytes: Int
    public let sha256: String

    public init(name: String, stored: String, address: String, bytes: Int, sha256: String) {
        (self.name, self.stored, self.address, self.bytes, self.sha256) = (name, stored, address, bytes, sha256)
    }
}

/// Keeps the files with words that are not inside the app.
public struct WordStore: Sendable {
    /// Why words did not come, by the name of its notice in texts.ts.
    public enum Refusal: String, Error {
        case needsAccess = "wordsNeedAccess"
        case offline = "wordsOffline"
        case notFound = "wordsNotFound"
        case missing = "wordsMissing"
        case damaged = "wordsDamaged"
    }

    private let folder: URL

    public init(folder: URL) { self.folder = folder }

    /// The place of a stored file, or nil before it was fetched.
    public func place(of name: String) -> URL? {
        let url = folder.appending(path: name)
        return FileManager.default.fileExists(atPath: url.path) ? url : nil
    }

    public func fetch(_ downloads: [Download]) async throws {
        for download in downloads {
            guard download.address.hasPrefix("https://"), let url = URL(string: download.address) else {
                throw Refusal.missing
            }
            try keep(await content(of: url), as: download)
        }
    }

    private func content(of url: URL) async throws -> Data {
        let content: Data, response: URLResponse
        do {
            (content, response) = try await URLSession.shared.data(from: url)
        } catch is URLError {
            throw Refusal.offline
        }
        switch (response as? HTTPURLResponse)?.statusCode {
        case 200: return content
        case 404: throw Refusal.notFound
        default: throw Refusal.missing
        }
    }

    /// Stores a file only when it is the one that this version of the app expects.
    public func keep(_ content: Data, as download: Download) throws {
        let sum = SHA256.hash(data: content).map { String(format: "%02x", $0) }.joined()
        guard content.count == download.bytes, sum == download.sha256 else { throw Refusal.damaged }
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try content.write(to: folder.appending(path: download.stored), options: .atomic)
        // Files of earlier versions of the app.
        for name in try FileManager.default.contentsOfDirectory(atPath: folder.path) where name.hasSuffix("-\(download.name)") && name != download.stored {
            try FileManager.default.removeItem(at: folder.appending(path: name))
        }
    }
}
