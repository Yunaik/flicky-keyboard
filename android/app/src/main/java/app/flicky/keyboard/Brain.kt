package app.flicky.keyboard

import android.os.Handler
import android.os.Looper
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.nio.ByteBuffer

/** The app side of the keyboard; `Phone` in bridge.ts describes the calls. */
interface Phone {
    fun has(name: String): Boolean
    fun read(name: String): ByteBuffer
    fun fetchWords(downloads: List<Download>)
    fun edit(deleteBefore: Int, insert: String)
    fun act(action: String)
    fun moveCursor(steps: Int)
    fun enter()
    fun hide()
    fun switchKeyboard()
    fun paste()
    fun choosePhoto()
    fun openApp()
    fun vibrate(strength: String)
    fun click(sound: String)
    fun keep(key: String, value: String)
    fun draw(board: Board)
}

/** The script threw; brain.cpp gives the message. */
class ScriptError(message: String) : RuntimeException(message)

/** Runs the shared script with the Rust engine; locale is the first language of the phone, such as "pt-BR". All calls must come from the main thread. */
class Brain(private val phone: Phone, script: ByteArray, settings: String, learned: String, locale: String) {
    private val handler = Handler(Looper.getMainLooper())
    private val timers = HashMap<Int, Runnable>()
    private var board: Board? = null
    private var handle = create(script, settings.toByteArray(), learned.toByteArray(), locale.toByteArray())

    fun enterField(field: Field) = send("enterField", field.kind == Field.Kind.TEXT, field.capitalizes, field.kind.layer)
    fun sync(text: String, hasOther: Boolean) = send("sync", text, hasOther)
    fun loseText() = send("loseText")
    fun setScreen(width: Double, height: Double, isDark: Boolean, isHalfFolded: Boolean) = send("setScreen", width, height, isDark, isHalfFolded)
    fun down(id: Int, x: Double, y: Double, milliseconds: Long) = send("down", id, x, y, milliseconds)
    fun move(id: Int, x: Double, y: Double) = send("move", id, x, y)
    fun up(id: Int) = send("up", id)
    fun cancel() = send("cancel")
    fun tapBar(index: Int) = send("tapBar", index)
    fun choose(row: String, option: Int) = send("choose", row, option)
    fun pickEmoji(emoji: String) = send("pickEmoji", emoji)
    fun scrolledTo(group: Int) = send("scrolledTo", group)
    fun pasted(text: String, isSecret: Boolean) = send("pasted", text, isSecret)
    fun photoChosen(path: String) = send("photoChosen", path)
    fun wordsArrived(names: List<String>) = send("wordsArrived", names.joinToString(" "))
    fun wordsFailed(names: List<String>, reason: Refusal) = send("wordsFailed", names.joinToString(" "), reason.notice)

    /** Shows a text by its name in texts.ts. */
    fun tell(notice: String) = send("tell", notice)
    fun stop() = send("stop")

    /** The groups of the emoji panel while it is open; the first one has the last used emoji. */
    fun emojiGroups(): List<EmojiGroup> {
        val text = checkNotNull(ask("emojiGroups")) { "the script gave no emoji" }
        return JSONArray(text).objects().map(::EmojiGroup)
    }

    fun close() {
        send("close")
        timers.values.forEach(handler::removeCallbacks)
        timers.clear()
        destroy(handle)
        handle = 0
    }

    private fun send(name: String, vararg values: Any) {
        ask(name, *values)
    }

    private fun ask(name: String, vararg values: Any): String? {
        check(handle != 0L) { "$name was called after close" }
        return logged { call(handle, name.toByteArray(), JSONArray(values).toString().toByteArray())?.decodeToString() }
    }

    /** The C++ part calls this for each call of the script: its name and the values as text. */
    @Suppress("unused")
    private fun received(sent: Array<ByteArray>): ByteArray? {
        val name = sent[0].decodeToString()
        val value = { index: Int -> sent[index + 1].decodeToString() }
        when (name) {
            "draw" -> Board(JSONObject(value(0)), board).let { board = it; phone.draw(it) }
            "edit" -> phone.edit(value(0).toInt(), value(1))
            "startTimer" -> startTimer(value(0).toInt(), value(1).toDouble().toLong())
            "stopTimer" -> timers.remove(value(0).toInt())?.let(handler::removeCallbacks)
            "vibrate" -> phone.vibrate(value(0))
            "click" -> phone.click(value(0))
            "act" -> phone.act(value(0))
            "moveCursor" -> phone.moveCursor(value(0).toInt())
            "enter" -> phone.enter()
            "hide" -> phone.hide()
            "switchKeyboard" -> phone.switchKeyboard()
            "paste" -> phone.paste()
            "choosePhoto" -> phone.choosePhoto()
            "openApp" -> phone.openApp()
            "keep" -> phone.keep(value(0), value(1))
            "has" -> return phone.has(value(0)).toString().toByteArray()
            "fetchWords" -> phone.fetchWords(JSONArray(value(0)).objects().map(::Download))
            else -> error("the script called $name")
        }
        return null
    }

    @Suppress("unused")
    private fun read(name: ByteArray): ByteBuffer = phone.read(name.decodeToString())

    private fun startTimer(number: Int, milliseconds: Long) {
        val timer = Runnable {
            timers.remove(number)
            logged { fire(handle, number) }
        }
        timers[number] = timer
        handler.postDelayed(timer, milliseconds)
    }

    /** One failed touch must not take the keyboard away. */
    private fun <Result> logged(run: () -> Result): Result? = try {
        run()
    } catch (error: ScriptError) {
        Log.e("Flicky", "the script failed", error)
        null
    }

    private external fun create(script: ByteArray, settings: ByteArray, learned: ByteArray, locale: ByteArray): Long
    private external fun call(handle: Long, name: ByteArray, arguments: ByteArray): ByteArray?
    private external fun fire(handle: Long, timer: Int)
    private external fun destroy(handle: Long)

    private companion object {
        init {
            System.loadLibrary("flicky")
        }
    }
}
