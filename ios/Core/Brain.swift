import FlickyFFI
import Foundation
import JavaScriptCore
import os

/// The app side of the keyboard; `Host` in controller.ts describes the calls.
public protocol Phone: AnyObject {
    func edit(deleteBefore: Int, insert: String)
    func act(_ action: String)
    func moveCursor(_ steps: Int)
    func enter()
    func hide()
    func switchKeyboard()
    func paste()
    func vibrate(_ strength: String)
    func click(_ sound: String)
    func keep(_ key: String, _ value: String)
    /// Answers with `wordsArrived` or `wordsFailed`.
    func fetchWords(_ downloads: [Download])
    func draw(_ board: Board)
}

/// Runs the shared TypeScript controller with the Rust engine. All calls must come from the main thread.
public final class Brain {
    public struct ScriptError: Error { public let message: String }

    private let context: JSContext
    private let file: (String) throws -> URL
    /// The script reads the mapped files in place.
    private var files: [String: NSData] = [:]
    private let log = Logger(subsystem: "app.flicky.keyboard", category: "script")
    private weak var phone: Phone?
    private var keyboard: JSValue?
    private var timers: [Int: Timer] = [:]
    private var lastTimer = 0
    private var board: Board?
    private var stored: [String: String]

    /// language is the one of the texts, and phoneLanguage the first one of the phone; file gives the place of a resource by its name.
    public init(phone: Phone, settings: String, learned: String, language: String, phoneLanguage: String, file: @escaping (String) throws -> URL) throws {
        guard let context = JSContext() else { throw ScriptError(message: "no JavaScript context") }
        self.context = context
        self.phone = phone
        self.file = file
        stored = ["settings": settings, "learned": learned]
        var failure: String?
        context.exceptionHandler = { _, error in failure = error?.toString() ?? "unknown error" }
        let script = try file("flicky.js")
        context.evaluateScript(try String(contentsOf: script, encoding: .utf8), withSourceURL: script)
        let started = context.objectForKeyedSubscript("flicky").invokeMethod("start", withArguments: [calls(), settings, learned, language, phoneLanguage])
        if let failure { throw ScriptError(message: failure) }
        guard let started, started.isObject else { throw ScriptError(message: "the script did not start") }
        keyboard = started
        context.exceptionHandler = { [log] _, error in
            log.error("\(error?.toString() ?? "unknown error", privacy: .private)")
        }
    }

    deinit {
        timers.values.forEach { $0.invalidate() }
        send("close")
    }

    /// Whether these stored values are what this brain started with or stored last.
    public func isCurrent(settings: String, learned: String) -> Bool { stored == ["settings": settings, "learned": learned] }

    public func enterField(isText: Bool, capitalizes: Bool, layer: String) { send("enterField", isText, capitalizes, layer) }
    public func sync(_ text: String, hasOther: Bool) { send("sync", text, hasOther) }
    public func setScreen(_ size: CGSize, isDark: Bool) { send("setScreen", size.width, size.height, isDark) }
    public func down(_ id: Int, _ point: CGPoint, at seconds: TimeInterval) { send("down", id, point.x, point.y, seconds * 1000) }
    public func move(_ id: Int, _ point: CGPoint) { send("move", id, point.x, point.y) }
    public func up(_ id: Int) { send("up", id) }
    public func cancel() { send("cancel") }
    public func tapBar(_ index: Int) { send("tapBar", index) }
    public func choose(_ row: String, _ option: Int) { send("choose", row, option) }
    public func pickEmoji(_ emoji: String) { send("pickEmoji", emoji) }
    public func scrolledTo(_ group: Int) { send("scrolledTo", group) }
    public func pasted(_ text: String) { send("pasted", text) }
    public func wordsArrived(_ names: [String]) { send("wordsArrived", names.joined(separator: " ")) }
    public func wordsFailed(_ names: [String], _ reason: WordStore.Refusal) { send("wordsFailed", names.joined(separator: " "), reason.rawValue) }
    /// Shows a notice of texts.ts by its name.
    public func tell(_ notice: String) { send("tell", notice) }
    public func stop() { send("stop") }

    /// The groups of the emoji panel while it is open; the first one has the last used emoji.
    public func emojiGroups() -> [EmojiGroup] {
        guard let text = keyboard?.invokeMethod("emojiGroups", withArguments: [])?.toString() else { return [] }
        do {
            return try JSONDecoder().decode([EmojiGroup].self, from: Data(text.utf8))
        } catch {
            preconditionFailure("the emoji are not readable: \(error)")
        }
    }

    private func send(_ name: String, _ values: Any...) {
        keyboard?.invokeMethod(name, withArguments: values)
    }

    private func read(_ name: String) -> JSValue? {
        do {
            let mapped = try files[name] ?? NSData(contentsOf: file(name), options: .alwaysMapped)
            files[name] = mapped
            let bytes = UnsafeMutableRawPointer(mutating: mapped.bytes)
            let made = JSObjectMakeArrayBufferWithBytesNoCopy(context.jsGlobalContextRef, bytes, mapped.length, nil, nil, nil)
            return JSValue(jsValueRef: made, in: context)
        } catch {
            Self.fail("\(name) is not readable: \(error)")
            return nil
        }
    }

    private func calls() -> [String: Any] {
        let read: @convention(block) (String) -> JSValue? = { [weak self] in self?.read($0) }
        let has: @convention(block) (String) -> Bool = { [weak self] name in (try? self?.file(name)) != nil }
        let fetchWords: @convention(block) (String) -> Void = { [weak self] in self?.fetchWords($0) }
        let open: @convention(block) (JSValue, String) -> Int = { dictionary, keys in
            let (context, value) = (dictionary.context.jsGlobalContextRef, dictionary.jsValueRef)
            let bytes = JSObjectGetArrayBufferBytesPtr(context, value, nil)?.assumingMemoryBound(to: UInt8.self)
            let size = JSObjectGetArrayBufferByteLength(context, value, nil)
            let number = Array(keys.utf8).withUnsafeBufferPointer { flicky_open(bytes, size, $0.baseAddress, $0.count) }
            if number < 0 { Self.fail("the dictionary is not usable") }
            return Int(number)
        }
        let attach: @convention(block) (Int, Int, JSValue) -> Void = { number, table, file in
            let (context, value) = (file.context.jsGlobalContextRef, file.jsValueRef)
            let bytes = JSObjectGetArrayBufferBytesPtr(context, value, nil)?.assumingMemoryBound(to: UInt8.self)
            let size = JSObjectGetArrayBufferByteLength(context, value, nil)
            if flicky_attach(UInt32(number), UInt32(table), bytes, size) < 0 { Self.fail("the table is not usable") }
        }
        let close: @convention(block) (Int) -> Void = { flicky_close(UInt32($0)) }
        let ask: @convention(block) (Int, Int, String) -> String = { number, question, text in
            let length = Array(text.utf8).withUnsafeBufferPointer {
                flicky_ask(UInt32(number), UInt32(question), $0.baseAddress, $0.count)
            }
            if length < 0 { Self.fail("the engine could not answer") }
            return String(decoding: UnsafeBufferPointer(start: flicky_answer(), count: max(0, Int(length))), as: UTF8.self)
        }
        let edit: @convention(block) (Int, String) -> Void = { [weak self] in self?.phone?.edit(deleteBefore: $0, insert: $1) }
        let act: @convention(block) (String) -> Void = { [weak self] in self?.phone?.act($0) }
        let moveCursor: @convention(block) (Int) -> Void = { [weak self] in self?.phone?.moveCursor($0) }
        let enter: @convention(block) () -> Void = { [weak self] in self?.phone?.enter() }
        let hide: @convention(block) () -> Void = { [weak self] in self?.phone?.hide() }
        let switchKeyboard: @convention(block) () -> Void = { [weak self] in self?.phone?.switchKeyboard() }
        let paste: @convention(block) () -> Void = { [weak self] in self?.phone?.paste() }
        let vibrate: @convention(block) (String) -> Void = { [weak self] in self?.phone?.vibrate($0) }
        let click: @convention(block) (String) -> Void = { [weak self] in self?.phone?.click($0) }
        let keep: @convention(block) (String, String) -> Void = { [weak self] in self?.keep($0, $1) }
        let draw: @convention(block) (String) -> Void = { [weak self] in self?.draw($0) }
        let startTimer: @convention(block) (JSValue, Double) -> Int = { [weak self] in self?.startTimer($0, $1) ?? 0 }
        let stopTimer: @convention(block) (Int) -> Void = { [weak self] in self?.timers.removeValue(forKey: $0)?.invalidate() }
        return [
            "has": has, "fetchWords": fetchWords, "read": read, "open": open, "attach": attach, "close": close, "ask": ask, "edit": edit, "act": act, "moveCursor": moveCursor, "enter": enter, "hide": hide,
            "switchKeyboard": switchKeyboard, "paste": paste, "vibrate": vibrate, "click": click, "keep": keep, "draw": draw, "startTimer": startTimer, "stopTimer": stopTimer,
        ]
    }

    /// Throws in the script that called Swift.
    private static func fail(_ message: String) {
        guard let context = JSContext.current() else { return }
        context.exception = JSValue(newErrorFromMessage: message, in: context)
    }

    private func fetchWords(_ downloads: String) {
        do {
            phone?.fetchWords(try JSONDecoder().decode([Download].self, from: Data(downloads.utf8)))
        } catch {
            Self.fail("the downloads are not readable: \(error)")
        }
    }

    private func keep(_ key: String, _ value: String) {
        stored[key] = value
        phone?.keep(key, value)
    }

    private func draw(_ view: String) {
        do {
            let next = try Board(Data(view.utf8), after: board)
            board = next
            phone?.draw(next)
        } catch {
            Self.fail("the board is not readable: \(error)")
        }
    }

    private func startTimer(_ callback: JSValue, _ milliseconds: Double) -> Int {
        lastTimer += 1
        let number = lastTimer
        let timer = Timer(timeInterval: milliseconds / 1000, repeats: false) { [weak self] _ in
            self?.timers[number] = nil
            callback.call(withArguments: [])
        }
        timers[number] = timer
        // Common modes keep a held key alive while the app scrolls.
        RunLoop.main.add(timer, forMode: .common)
        return number
    }
}
