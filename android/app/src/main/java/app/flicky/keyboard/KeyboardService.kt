package app.flicky.keyboard

import android.content.ClipboardManager
import android.content.Intent
import android.content.res.Configuration
import android.icu.text.BreakIterator
import android.inputmethodservice.InputMethodService
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.InputType
import android.util.Log
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowManager
import android.view.accessibility.AccessibilityManager
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputConnection
import android.view.inputmethod.InputMethodManager
import android.widget.FrameLayout
import java.io.File
import java.io.IOException
import java.nio.ByteBuffer
import java.util.concurrent.Executors
import kotlin.math.abs

/** Connects the script to the text field of the current app. */
class KeyboardService : InputMethodService(), Phone, TouchTarget, EmojiTarget {
    private val handler = Handler(Looper.getMainLooper())
    private val network = Executors.newSingleThreadExecutor()
    private lateinit var words: WordStore
    private lateinit var feedback: Feedback
    internal lateinit var brain: Brain
        private set
    private lateinit var hinge: Hinge
    /** The language of the texts, such as "pt-BR". */
    private var locale = ""
    private val store by lazy { getSharedPreferences("flicky", MODE_PRIVATE) }
    internal var panel: Panel? = null
        private set
    private var field: Field? = null
    private var isRaw = false
    private val selection = Selection()
    /** The script knows the text of this field, from the app or because it started with none. */
    private var hasText = false
    private val reading = Runnable {
        selection.settle()
        read()
    }

    override fun onCreate() {
        super.onCreate()
        words = WordStore(assets, File(filesDir, "words"))
        feedback = Feedback(this)
        hinge = Hinge(this, ::showScreen)
        brain = startBrain()
        running = this
    }

    override fun onDestroy() {
        // An open keyboard ends its input here, which saves the statistics with the script.
        super.onDestroy()
        running = null
        handler.removeCallbacksAndMessages(null)
        hinge.rest()
        network.shutdownNow()
        brain.close()
        feedback.close()
    }

    /** Starts with less of what is stored when it cannot be read. */
    private fun startBrain(): Brain {
        locale = currentLocale()
        val script = assets.open("flicky.js").use { it.readBytes() }
        val (settings, learned) = Pair(store.getString("settings", "").orEmpty(), store.getString("learned", "").orEmpty())
        for ((some, own) in listOf(Pair(settings, learned), Pair("", learned), Pair(settings, ""))) {
            try {
                return Brain(this, script, some, own, locale)
            } catch (error: ScriptError) {
                Log.e(TAG, "starting with less of what is stored", error)
            }
        }
        return Brain(this, script, "", "", locale)
    }

    override fun onCreateInputView(): View {
        val made = Panel()
        panel = made
        showScreen()
        return made
    }

    /** The keyboard would cover the app with a field of its own on a phone on its side. */
    override fun onEvaluateFullscreenMode(): Boolean = false

    override fun onStartInput(info: EditorInfo, restarting: Boolean) {
        super.onStartInput(info, restarting)
        // For a field that starts again, Android 10 can give the selection from before the last report.
        if (restarting) selection.forget() else selection.set(info.initialSelStart, info.initialSelEnd)
    }

    override fun onStartInputView(info: EditorInfo, restarting: Boolean) {
        super.onStartInputView(info, restarting)
        hinge.watch()
        showScreen()
        val next = Field(info)
        isRaw = info.inputType == InputType.TYPE_NULL
        // An app also starts its field again after it changed the text, for example when it sent a message.
        if (!restarting || next != field) brain.enterField(next)
        field = next
        readAgain()
    }

    override fun onFinishInputView(finishingInput: Boolean) {
        super.onFinishInputView(finishingInput)
        handler.removeCallbacks(reading)
        hinge.rest()
        brain.stop()
        field = null
    }

    override fun onUpdateSelection(oldStart: Int, oldEnd: Int, newStart: Int, newEnd: Int, composingStart: Int, composingEnd: Int) {
        super.onUpdateSelection(oldStart, oldEnd, newStart, newEnd, composingStart, composingEnd)
        selection.report(newStart, newEnd)
        readSoon()
    }

    override fun onConfigurationChanged(configuration: Configuration) {
        super.onConfigurationChanged(configuration)
        if (currentLocale() != locale) restart()
        showScreen()
    }

    private fun currentLocale(): String = resources.configuration.locales[0].toLanguageTag()

    /** Another language of the phone changes every text. */
    private fun restart() {
        brain.stop()
        brain.close()
        brain = startBrain()
        field?.let {
            brain.enterField(it)
            readAgain()
        }
    }

    /** Reads the text once typing pauses, because each edit from here also reports a change. */
    private fun readSoon() {
        handler.removeCallbacks(reading)
        handler.postDelayed(reading, PAUSE_BEFORE_READING)
    }

    /** For a script that does not know the text yet. */
    private fun readAgain() {
        hasText = false
        read()
    }

    private fun read() {
        val connection = currentInputConnection ?: return
        val text = connection.getTextBeforeCursor(CONTEXT_LENGTH, 0)
        // A slow app or a terminal gives nothing, which does not mean that its field is empty.
        if (text != null) brain.sync(text.toString(), hasOtherText(connection, text)) else if (!hasText) brain.loseText()
        hasText = text != null || hasText
        // Until the app reports a selection, all the text before the cursor says where the cursor is.
        if (!selection.isKnown && text != null && text.length < CONTEXT_LENGTH) {
            selection.set(text.length, text.length + (connection.getSelectedText(0)?.length ?: 0))
        }
    }

    /** True unless the app says that the text before the cursor is all of the field; an app that gives no answer may have more. */
    private fun hasOtherText(connection: InputConnection, before: CharSequence): Boolean {
        // The report that all the text was selected may be late, and the field would then look empty.
        val isSelected = if (before.isEmpty()) !connection.getSelectedText(0).isNullOrEmpty() else hasSelection(connection)
        return isSelected || connection.getTextAfterCursor(1, 0)?.isEmpty() != true
    }

    /** Tells the script the size of the screen, and the width of the panel once it has one. */
    private fun showScreen() {
        val panel = panel ?: return
        val density = resources.displayMetrics.density
        val screen = screenSize()
        val width = panel.keysWidth.takeIf { it > 0 } ?: screen.first
        brain.setScreen(width / density.toDouble(), screen.second / density.toDouble(), Look.isDark(resources.configuration), hinge.isHalfFolded)
    }

    private fun screenSize(): Pair<Int, Int> {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val bounds = getSystemService(WindowManager::class.java).currentWindowMetrics.bounds
            return Pair(bounds.width(), bounds.height())
        }
        return resources.displayMetrics.let { Pair(it.widthPixels, it.heightPixels) }
    }

    override fun down(id: Int, x: Double, y: Double, milliseconds: Long) = brain.down(id, x, y, milliseconds)
    override fun move(id: Int, x: Double, y: Double) = brain.move(id, x, y)
    override fun up(id: Int) = brain.up(id)
    override fun cancel() = brain.cancel()
    override fun tapBar(index: Int) = brain.tapBar(index)
    override fun tapSearch() = brain.choose("emoji", 0)

    override fun pick(emoji: String) = brain.pickEmoji(emoji)
    override fun scrolledTo(group: Int) = brain.scrolledTo(group)

    override fun has(name: String): Boolean = words.has(name)
    override fun read(name: String): ByteBuffer = words.read(name)

    override fun fetchWords(downloads: List<Download>) {
        network.execute {
            val names = downloads.map(Download::name)
            try {
                words.fetch(downloads)
                answer { brain.wordsArrived(names) }
            } catch (error: IOException) {
                Log.w(TAG, "fetching words failed", error)
                val reason = (error as? RefusedWords)?.refusal ?: Refusal.MISSING
                answer { brain.wordsFailed(names, reason) }
            }
        }
    }

    /** A download can end after the keyboard. */
    private fun answer(use: () -> Unit) {
        handler.post { if (running === this) use() }
    }

    override fun edit(deleteBefore: Int, insert: String) {
        val connection = currentInputConnection ?: return
        // A selection is what the user wants to delete.
        val erasesSelection = deleteBefore > 0 && insert.isEmpty() && hasSelection(connection)
        moveSelection(deleteBefore, insert.length)
        // Each call goes to the app, so one letter must not take three of them.
        val hasTwoParts = deleteBefore > 0 && insert.isNotEmpty()
        if (hasTwoParts) connection.beginBatchEdit()
        when {
            erasesSelection -> connection.commitText("", 1)
            // Terminals have no text to change and read keys.
            isRaw -> repeat(deleteBefore) { sendDownUpKeyEvents(KeyEvent.KEYCODE_DEL) }
            // The text may be unknown, and half an emoji must not stay.
            deleteBefore == 1 -> connection.deleteSurroundingTextInCodePoints(1, 0)
            deleteBefore > 0 -> connection.deleteSurroundingText(deleteBefore, 0)
        }
        if (insert.isNotEmpty()) connection.commitText(insert, 1)
        if (hasTwoParts) connection.endBatchEdit()
        readSoon()
    }

    /** Asks the app only when it has not reported a selection, because its answer can take long. */
    private fun hasSelection(connection: InputConnection): Boolean =
        if (selection.isKnown) !selection.isEmpty else !connection.getSelectedText(0).isNullOrEmpty()

    /** The next touch may come before the app reports the new cursor. Runs before the edit, because a field of this app reports at once. */
    private fun moveSelection(deleted: Int, inserted: Int) {
        if (!selection.isKnown) return
        val first = selection.range.first
        val start = if (!selection.isEmpty && inserted == 0) first else maxOf(0, first - deleted)
        selection.put(start + inserted)
    }

    override fun act(action: String) {
        val item = when (action) {
            "selectAll" -> android.R.id.selectAll
            "cut" -> android.R.id.cut
            "copy" -> android.R.id.copy
            "paste" -> android.R.id.paste
            else -> error("$action is no action")
        }
        currentInputConnection?.performContextMenuAction(item)
        readSoon()
    }

    override fun moveCursor(steps: Int) {
        // The script forgets the text with each step, also when the cursor cannot go further.
        readSoon()
        val connection = currentInputConnection ?: return
        val isBack = steps < 0
        val near = if (isBack) connection.getTextBeforeCursor(NEAR, 0) else connection.getTextAfterCursor(NEAR, 0)
        // An arrow key at the end of a text would go to the next field.
        if (near != null && near.isEmpty() && !isRaw) return
        if (near == null || isRaw || !selection.isKnown) {
            repeat(abs(steps)) { sendDownUpKeyEvents(if (isBack) KeyEvent.KEYCODE_DPAD_LEFT else KeyEvent.KEYCODE_DPAD_RIGHT) }
        } else {
            // The steps go through the text, as on iPhone, so in Arabic a step to the right goes back on the screen.
            val characters = BreakIterator.getCharacterInstance().apply { setText(near.toString()) }
            var place = if (isBack) characters.last() else characters.first()
            repeat(abs(steps)) { place = (if (isBack) characters.previous() else characters.next()).takeIf { it != BreakIterator.DONE } ?: place }
            val cursor = if (isBack) selection.range.first - near.length + place else selection.range.last + place
            selection.put(cursor)
            connection.setSelection(cursor, cursor)
        }
    }

    /** Does what the app wrote on the Enter key, such as send or search, or starts a new line. */
    override fun enter() {
        if (isRaw) {
            sendDownUpKeyEvents(KeyEvent.KEYCODE_ENTER)
        } else if (sendDefaultEditorAction(true)) {
            // The script believes in a new line, and the text may also be gone after a moment.
            handler.post(::read)
        } else {
            moveSelection(0, 1)
            currentInputConnection?.commitText("\n", 1)
        }
        readSoon()
    }

    override fun hide() = requestHideSelf(0)

    override fun switchKeyboard() {
        if (!switchToNextInputMethod(false)) getSystemService(InputMethodManager::class.java).showInputMethodPicker()
    }

    override fun paste() {
        val clip = getSystemService(ClipboardManager::class.java).primaryClip
        val text = clip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.text?.toString().orEmpty()
        val isSecret = clip?.description?.extras?.getBoolean(SENSITIVE) == true
        if (text.isEmpty()) brain.tell("emptyClipboard") else brain.pasted(text, isSecret)
    }

    override fun choosePhoto() = startActivity(Intent(this, PhotoActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))

    /** Starts the app as its icon does, or the icon would open a second screen later. The keyboard may cover the app, so it goes away. */
    override fun openApp() {
        startActivity(checkNotNull(packageManager.getLaunchIntentForPackage(packageName)).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP))
        hide()
    }

    override fun vibrate(strength: String) = feedback.vibrate(strength)
    override fun click(sound: String) = feedback.click(sound)
    override fun keep(key: String, value: String) = store.edit().putString(key, value).apply()

    override fun draw(board: Board) {
        panel?.show(board)
    }

    /** The board with the page or the emoji on it, above the system's navigation bar. */
    internal inner class Panel : FrameLayout(this) {
        val boardView = BoardView(context, this@KeyboardService)
        private var pageView: PageView? = null
        private var emojiView: EmojiView? = null
        private var spokenKeys: SpokenKeys? = null
        private val talks = getSystemService(AccessibilityManager::class.java)
        /** The height of the page above the board, in pixels. */
        private val pageHeight get() = Math.round((boardView.board?.pageHeight ?: 0f) * resources.displayMetrics.density)
        val keysWidth get() = boardView.width

        init {
            addView(boardView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT))
        }

        override fun onApplyWindowInsets(insets: WindowInsets): WindowInsets {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                setPadding(bars.left, 0, bars.right, bars.bottom)
                // The bars can arrive during a layout, which does not hear that the panel needs another height.
                post(::requestLayout)
            }
            return insets
        }

        /** The page and the emoji scroll and would take the whole screen. */
        override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
            super.onMeasure(widthMeasureSpec, MeasureSpec.makeMeasureSpec(pageHeight + boardView.fullHeight + paddingTop + paddingBottom, MeasureSpec.EXACTLY))
        }

        override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
            val before = keysWidth
            super.onLayout(changed, left, top, right, bottom)
            // A new width changes the height, which must wait for the end of this layout.
            if (keysWidth != before) post(::showScreen)
        }

        fun show(board: Board) {
            val hasNewKeys = boardView.board?.hasSameKeys(board) != true
            boardView.board = board
            val place = boardView.layoutParams as LayoutParams
            if (place.topMargin != pageHeight) boardView.layoutParams = place.apply { topMargin = pageHeight }
            // The colour under the system's navigation bar.
            if (hasNewKeys) {
                val ground = if (board.page != null && board.pageHeight == 0f) board.sheet.ground else board.palette.board.last()
                setBackgroundColor(ground)
                window.window?.let { Look.fitBars(it, ground) }
            }
            show(board.page, board)
            name(board)
            show(board.emoji, board)
        }

        private fun show(page: Page?, board: Board) {
            if (page == null) {
                pageView?.let(::removeView)
                pageView = null
                return
            }
            val view = pageView ?: PageView(context, page, board.sheet, board.labels, boardView.picture) { row, option -> brain.choose(row, option) }.also { pageView = it; cover(it) }
            view.sheet = board.sheet
            view.page = page
            // Without a height of its own the page covers the board.
            val height = if (pageHeight > 0) pageHeight else ViewGroup.LayoutParams.MATCH_PARENT
            if (view.layoutParams.height != height) view.layoutParams = view.layoutParams.apply { this.height = height }
        }

        /** Tells TalkBack about the keys, which are only drawn. The emoji are views and always need it for the keys beside them. */
        private fun name(board: Board) {
            val isCovered = board.page != null && board.pageHeight == 0f
            if (isCovered || (board.emoji == null && !talks.isTouchExplorationEnabled)) {
                spokenKeys?.let(::removeView)
                spokenKeys = null
                return
            }
            val spoken = spokenKeys ?: SpokenKeys(context, ::press, ::chooseInBar).also { spokenKeys = it; cover(it) }
            val place = spoken.layoutParams as LayoutParams
            if (place.topMargin != pageHeight) spoken.layoutParams = place.apply { topMargin = pageHeight }
            spoken.show(board, keysWidth)
        }

        private fun chooseInBar(index: Int) {
            if (boardView.board?.notice?.isEmpty() == true) brain.tapBar(index)
        }

        private fun show(emoji: EmojiPanel?, board: Board) {
            if (emoji == null) {
                emojiView?.let(::removeView)
                emojiView = null
                return
            }
            val density = resources.displayMetrics.density
            val grid = emojiView ?: EmojiView(context, brain.emojiGroups(), this@KeyboardService).also { emojiView = it; addView(it) }
            val place = LayoutParams(Math.round(emoji.width * density), Math.round(emoji.height * density), Gravity.TOP or Gravity.LEFT)
            place.leftMargin = Math.round(emoji.left * density)
            place.topMargin = Math.round(board.stripHeight * density)
            if (grid.isElsewhere(place)) grid.layoutParams = place
            grid.jumpTo(emoji)
        }

        private fun View.isElsewhere(place: LayoutParams): Boolean = (layoutParams as LayoutParams).let {
            listOf(it.width, it.height, it.leftMargin, it.topMargin) != listOf(place.width, place.height, place.leftMargin, place.topMargin)
        }

        private fun press(key: Key) {
            val board = boardView.board ?: return
            val frame = board.frame(key, keysWidth / resources.displayMetrics.density)
            brain.down(SPOKEN_FINGER, frame.centerX().toDouble(), (frame.centerY() - board.stripHeight).toDouble(), SystemClock.uptimeMillis())
            brain.up(SPOKEN_FINGER)
        }

        private fun cover(view: View) = addView(view, LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    }

    companion object {
        private const val TAG = "Flicky"
        private const val PAUSE_BEFORE_READING = 120L
        /** CONTEXT_LENGTH in session.ts. */
        private const val CONTEXT_LENGTH = 256
        /** Characters beside the cursor that one step of a drag looks at. */
        private const val NEAR = 64
        /** No finger of BoardView has this number. */
        private const val SPOKEN_FINGER = -1
        /** ClipDescription.EXTRA_IS_SENSITIVE, which password managers also set on older phones. */
        private const val SENSITIVE = "android.content.extra.IS_SENSITIVE"
        internal var running: KeyboardService? = null
            private set

        /** PhotoActivity runs in the same process as the keyboard. False when the keyboard has ended since. */
        fun photoChosen(path: String): Boolean {
            val brain = running?.brain ?: return false
            brain.photoChosen(path)
            return true
        }
    }
}
