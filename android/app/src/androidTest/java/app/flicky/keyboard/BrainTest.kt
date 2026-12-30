package app.flicky.keyboard

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.nio.ByteBuffer
import java.security.MessageDigest

/** Applies the edits of the script to a text. */
private class FakePhone(private val words: WordStore) : Phone {
    var text = ""
    lateinit var board: Board
    val calls = mutableListOf<String>()
    val kept = HashMap<String, String>()

    override fun has(name: String) = words.has(name)
    override fun read(name: String): ByteBuffer = words.read(name)
    override fun fetchWords(downloads: List<Download>) { calls += "fetch ${downloads.map(Download::name)}" }
    override fun edit(deleteBefore: Int, insert: String) { text = text.dropLast(deleteBefore) + insert }
    override fun act(action: String) { calls += action }
    override fun moveCursor(steps: Int) { calls += "cursor $steps" }
    override fun enter() { text += "\n" }
    override fun hide() { calls += "hide" }
    override fun switchKeyboard() { calls += "switch" }
    override fun paste() { calls += "paste" }
    override fun choosePhoto() { calls += "photo" }
    override fun openApp() { calls += "app" }
    override fun vibrate(strength: String) = Unit
    override fun click(sound: String) = Unit
    override fun keep(key: String, value: String) { kept[key] = value }
    override fun draw(board: Board) { this.board = board }
}

/** The script, QuickJS and the Rust engine together, without a text field. */
@RunWith(AndroidJUnit4::class)
class BrainTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext
    private val folder = File(context.cacheDir, "words-${System.nanoTime()}")
    private val words = WordStore(context.assets, folder)
    private val phone = FakePhone(words)
    private var clock = 0L

    private fun start(settings: String = ENGLISH, learned: String = "", locale: String = "en-GB"): Brain {
        val brain = Brain(phone, context.assets.open("flicky.js").use { it.readBytes() }, settings, learned, locale)
        brain.setScreen(412.0, 915.0, isDark = false, isHalfFolded = false)
        brain.enterField(Field(Field.Kind.TEXT, capitalizes = true))
        return brain
    }

    private fun Brain.touch(name: String, dx: Double = 0.0, dy: Double = 0.0) {
        val key = phone.board.layout.keys.first { it.label == name || it.kind == name }
        val frame = phone.board.frame(key, 412f)
        val (x, y) = Pair(frame.centerX().toDouble(), (frame.centerY() - phone.board.stripHeight).toDouble())
        clock += 1000
        down(1, x, y, clock)
        if (dx != 0.0 || dy != 0.0) move(1, x + dx, y + dy)
        up(1)
    }

    private fun onMain(run: () -> Unit) = instrumentation.runOnMainSync(run)

    @Test
    fun correctsAWordAndKeepsEmojiWhole() = onMain {
        val brain = start()
        "tje".forEach { brain.touch("$it") }
        brain.touch("g", dx = 60.0)
        assertEquals("The ", phone.text)
        brain.touch("back", dx = -40.0)
        assertNotNull(phone.board.emoji)
        assertEquals(9, brain.emojiGroups().size)
        brain.pickEmoji("👍🏽")
        assertEquals("The 👍🏽", phone.text)
        brain.touch("back")
        assertEquals("The ", phone.text)
        brain.close()
    }

    @Test
    fun suggestionsComeFromTheBackground() {
        lateinit var brain: Brain
        onMain {
            brain = start()
            "seeyoutomorrowmornin".forEach { brain.touch("$it") }
        }
        val end = System.currentTimeMillis() + 5000
        while (phone.board.options.words.isEmpty() && System.currentTimeMillis() < end) Thread.sleep(5)
        onMain {
            assertTrue("${phone.board.options.words}", phone.board.options.words.isNotEmpty())
            brain.close()
        }
    }

    @Test
    fun settingsAndOwnWordsComeBackAfterARestart() = onMain {
        val first = start()
        first.choose("settings", 0)
        assertEquals("Settings", phone.board.page?.title)
        first.choose("numberRow", 1)
        first.stop()
        first.close()
        val second = start(checkNotNull(phone.kept["settings"]), """["zorgblat"]""")
        assertTrue(phone.board.layout.keys.any { it.kind == "digit" })
        "zorgblst".forEach { second.touch("$it") }
        second.touch("g", dx = 60.0)
        assertEquals("Zorgblat ", phone.text)
        second.close()
    }

    @Test
    fun unreadableSettingsStopTheStartWithTheReason() = onMain {
        val error = assertThrows(ScriptError::class.java) { start(settings = "{") }
        assertTrue(error.message, error.message!!.contains("JSON") || error.message!!.contains("SyntaxError"))
    }

    @Test
    fun aLanguageWithoutWordsAsksForThem() = onMain {
        val brain = start(settings = """{"letters":{"tr":"turkish"}}""")
        assertEquals(listOf("fetch [tr.dict, tr.pairs]"), phone.calls)
        "merhaba".forEach { brain.touch("$it") }
        brain.touch("g", dx = 60.0)
        assertEquals("Merhaba ", phone.text)
        brain.close()
    }

    @Test
    fun onlyTheExpectedFileIsStored() {
        val content = "words".toByteArray()
        val sum = MessageDigest.getInstance("SHA-256").digest(content).joinToString("") { "%02x".format(it) }
        val download = Download("tr.dict", "12345678-tr.dict", "https://example.org/tr.dict", content.size, sum)
        folder.mkdirs()
        val old = File(folder, "00000000-tr.dict").apply { writeText("old") }
        val refused = assertThrows(RefusedWords::class.java) { words.keep("wrong".toByteArray(), download) }
        assertEquals(Refusal.DAMAGED, refused.refusal)
        assertThrows(FileNotFoundException::class.java) { words.read(download.stored) }
        assertTrue(old.exists())
        words.keep(content, download)
        assertEquals(content.size, words.read(download.stored).remaining())
        assertEquals(listOf(download.stored), folder.list()!!.toList())
        assertThrows(IOException::class.java) { words.fetch(listOf(Download("a", "a", "http://example.org", 1, sum))) }
    }

    @Test
    fun aServerThatDoesNotAnswerIsAProblemWithTheConnection() {
        val refused = assertThrows(RefusedWords::class.java) { words.fetch(listOf(Download("a", "a", "https://localhost:1/a", 1, ""))) }
        assertEquals(Refusal.OFFLINE, refused.refusal)
    }

    @Test
    fun everyPictureOfTheAppCanBeRead() {
        for (name in context.assets.list("")!!.filter { it.endsWith(".svg") }) context.assets.open(name).use(::Picture)
    }

    @Test
    fun aFreshInstallAsksForTheLanguageInTheLanguageOfThePhone() = onMain {
        val brain = start(settings = "", locale = "de-DE")
        assertEquals("Fertig", phone.board.labels.done)
        assertTrue(phone.board.page!!.sections.first().rows.first().title.startsWith("Deutsch"))
        brain.choose("start en", 0)
        assertEquals(null, phone.board.page)
        brain.close()
    }

    private companion object {
        const val ENGLISH = """{"letters":{"en":"qwerty"}}"""
    }
}
