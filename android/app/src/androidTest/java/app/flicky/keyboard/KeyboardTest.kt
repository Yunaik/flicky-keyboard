package app.flicky.keyboard

import android.accessibilityservice.AccessibilityService
import android.app.UiAutomation
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.os.ParcelFileDescriptor
import android.os.PersistableBundle
import android.os.SystemClock
import android.text.InputType
import android.util.Log
import android.view.Gravity
import android.view.InputDevice
import android.view.MotionEvent
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputConnection
import android.view.inputmethod.InputConnectionWrapper
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.FrameLayout
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.util.Locale

/** Real touches on the keyboard of the phone, with a text field of the app. */
@RunWith(AndroidJUnit4::class)
class KeyboardTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val automation = instrumentation.uiAutomation
    private val context = instrumentation.targetContext
    private lateinit var activity: SetupActivity
    private lateinit var field: EditText

    private val board get() = checkNotNull(KeyboardService.running?.panel?.boardView?.board)

    @Before
    fun openTheField() {
        shell("ime enable ${context.packageName}/.KeyboardService")
        shell("ime set ${context.packageName}/.KeyboardService")
        val intent = Intent(context, SetupActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
        activity = instrumentation.startActivitySync(intent) as SetupActivity
        field = activity.findViewById(R.id.sample)
        restart(SENTENCES or InputType.TYPE_TEXT_FLAG_MULTI_LINE)
        chooseEnglish()
    }

    /** A fresh install asks for the language first, except on an English phone. */
    private fun chooseEnglish() = instrumentation.runOnMainSync { if (board.page != null) KeyboardService.running!!.brain.choose("start en", 0) }

    @After
    fun close() {
        automation.setRotation(UiAutomation.ROTATION_UNFREEZE)
        instrumentation.runOnMainSync { activity.finish() }
        instrumentation.waitForIdleSync()
    }

    private fun shell(command: String) = ParcelFileDescriptor.AutoCloseInputStream(automation.executeShellCommand(command)).use { it.readBytes() }

    /** Gives the empty field a kind of text and shows the keyboard for it. */
    private fun restart(type: Int, options: Int = 0) {
        val keyboards = context.getSystemService(InputMethodManager::class.java)
        instrumentation.runOnMainSync {
            field.setText("")
            field.imeOptions = options
            field.inputType = type
            field.requestFocus()
            keyboards.restartInput(field)
        }
        waitFor("the keyboard") {
            instrumentation.runOnMainSync { keyboards.showSoftInput(field, 0) }
            KeyboardService.running?.panel?.let { it.isShown && it.boardView.width > 0 } == true
        }
        SystemClock.sleep(SETTLE)
    }

    private fun addField(): EditText = addField(::EditText)

    private fun addField(make: (Context) -> EditText): EditText {
        lateinit var made: EditText
        instrumentation.runOnMainSync {
            made = make(activity)
            activity.addContentView(made, FrameLayout.LayoutParams(200, 200, Gravity.END or Gravity.TOP))
        }
        return made
    }

    private fun waitFor(what: String, isDone: () -> Boolean) {
        val end = SystemClock.uptimeMillis() + PATIENCE
        while (!isDone()) {
            assertTrue("$what did not come", SystemClock.uptimeMillis() < end)
            SystemClock.sleep(20)
        }
    }

    private fun waitForText(text: String) {
        val end = SystemClock.uptimeMillis() + PATIENCE
        while (field.text.toString() != text && SystemClock.uptimeMillis() < end) SystemClock.sleep(10)
        assertEquals(text, field.text.toString())
    }

    /** The middle of a key on the screen, in pixels. */
    private fun placeOf(name: String): Pair<Float, Float> {
        val view = KeyboardService.running!!.panel!!.boardView
        val density = context.resources.displayMetrics.density
        val key = checkNotNull(board.layout.keys.find { it.label == name || it.kind == name }) { "no key $name" }
        val frame = board.frame(key, view.width / density)
        val corner = IntArray(2).also(view::getLocationOnScreen)
        return Pair(corner[0] + frame.centerX() * density, corner[1] + frame.centerY() * density)
    }

    private fun send(action: Int, start: Long, x: Float, y: Float) {
        val event = MotionEvent.obtain(start, SystemClock.uptimeMillis(), action, x, y, 0)
        event.source = InputDevice.SOURCE_TOUCHSCREEN
        assertTrue(automation.injectInputEvent(event, true))
        event.recycle()
    }

    private fun touch(name: String, dx: Int = 0, dy: Int = 0, hold: Long = 0) {
        val (x, y) = placeOf(name)
        val density = context.resources.displayMetrics.density
        val start = SystemClock.uptimeMillis()
        send(MotionEvent.ACTION_DOWN, start, x, y)
        SystemClock.sleep(hold)
        if (dx != 0 || dy != 0) for (step in 1..4) send(MotionEvent.ACTION_MOVE, start, x + dx * density * step / 4, y + dy * density * step / 4)
        send(MotionEvent.ACTION_UP, start, x + dx * density, y + dy * density)
    }

    private fun type(word: String) = word.forEach { touch("$it") }

    @Test
    fun aSwipeCorrectsAndAnotherOneDeletesTheWord() {
        type("tje")
        waitForText("Tje")
        touch("g", dx = 60)
        waitForText("The ")
        touch("g", dx = -60)
        waitForText("")
    }

    @Test
    fun aFieldThatAsksForNoCapitalsGetsNone() {
        restart(InputType.TYPE_CLASS_TEXT)
        type("tje")
        touch("g", dx = 60)
        waitForText("the ")
    }

    @Test
    fun aPasswordIsTypedAsItIsWithoutSuggestions() {
        restart(InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD)
        type("tje")
        touch("space")
        waitForText("tje ")
        SystemClock.sleep(SETTLE)
        assertTrue(board.options.words.isEmpty())
    }

    @Test
    fun aPrivateBrowserTabIsNeitherCorrectedNorLearnedFrom() {
        restart(InputType.TYPE_CLASS_TEXT, EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING)
        type("tje")
        touch("space")
        waitForText("tje ")
    }

    @Test
    fun aNumberFieldShowsDigits() {
        restart(InputType.TYPE_CLASS_NUMBER)
        touch("4")
        touch("2")
        waitForText("42")
    }

    @Test
    fun enterStartsANewLineOrDoesWhatTheAppAsksFor() {
        type("a")
        touch("back", dy = -45)
        waitForText("A\n")
        var done = 0
        instrumentation.runOnMainSync { field.setOnEditorActionListener { _, action, _ -> done = action; true } }
        restart(SENTENCES, EditorInfo.IME_ACTION_SEARCH)
        type("a")
        touch("back", dy = -45)
        waitFor("the search") { done == EditorInfo.IME_ACTION_SEARCH }
        // The field stays as it is, so the script must not believe in a new line.
        touch("space")
        type("b")
        touch("g", dx = -60)
        waitForText("A ")
    }

    @Test
    fun aSelectionIsReplacedOrDeletedAsAWhole() {
        instrumentation.runOnMainSync { field.setText("one two three"); field.setSelection(4, 7) }
        SystemClock.sleep(SETTLE)
        touch("back")
        waitForText("one  three")
        instrumentation.runOnMainSync { field.setSelection(0, 3) }
        SystemClock.sleep(SETTLE)
        type("x")
        waitForText("X  three")
    }

    @Test
    fun typingContinuesWhereTheUserPutsTheCursor() {
        instrumentation.runOnMainSync { field.setText("good day"); field.setSelection(5) }
        SystemClock.sleep(SETTLE)
        type("hwllo")
        touch("g", dx = 60)
        waitForText("good hello day")
    }

    @Test
    fun editShortcutsAndPasteUseTheClipboard() {
        type("abc")
        touch("a", dy = 45)
        SystemClock.sleep(SETTLE)
        touch("x", dy = 45)
        waitForText("")
        touch("v", dy = 45)
        waitForText("Abc")
        instrumentation.runOnMainSync {
            context.getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("", " 👍🏽 pasted"))
        }
        touch("layer", dy = -45)
        touch("Paste")
        waitForText("Abc 👍🏽 pasted")
    }

    @Test
    fun aHeldLetterMovesTheCursor() {
        type("abc")
        touch("g", dx = -40, hold = 600)
        waitFor("the cursor to move") { field.selectionStart < 3 }
    }

    @Test
    fun theCursorStopsAtTheEndsOfTheTextAndNeverLeavesTheField() {
        val neighbour = addField()
        instrumentation.runOnMainSync { field.setText("a👍b"); field.setSelection(1) }
        SystemClock.sleep(SETTLE)
        val service = KeyboardService.running!!
        val move = { steps: Int -> instrumentation.runOnMainSync { service.moveCursor(steps) } }
        move(1)
        waitFor("the cursor after the emoji") { field.selectionStart == 3 }
        repeat(3) { move(4) }
        SystemClock.sleep(SETTLE)
        assertEquals(4, field.selectionStart)
        repeat(3) { move(-4) }
        SystemClock.sleep(SETTLE)
        assertEquals(0, field.selectionStart)
        assertTrue(field.isFocused && !neighbour.isFocused)
    }

    @Test
    fun aCursorFarInALongTextMovesFromWhereItIs() {
        instrumentation.runOnMainSync { field.setText("word ".repeat(200)); field.setSelection(700) }
        SystemClock.sleep(SETTLE)
        instrumentation.runOnMainSync { KeyboardService.running!!.moveCursor(-2) }
        waitFor("the cursor") { field.selectionStart == 698 }
        // A text that starts again, for example after the app changed it, may come without a report.
        instrumentation.runOnMainSync { context.getSystemService(InputMethodManager::class.java).restartInput(field) }
        SystemClock.sleep(SETTLE)
        instrumentation.runOnMainSync { KeyboardService.running!!.moveCursor(3) }
        waitFor("the cursor after a restart") { field.selectionStart == 701 }
    }

    @Test
    fun aSecretFromTheClipboardIsWrittenButNotKept() {
        val clip = ClipData.newPlainText("", "S3cret!pw")
        clip.description.extras = PersistableBundle().apply { putBoolean("android.content.extra.IS_SENSITIVE", true) }
        instrumentation.runOnMainSync { context.getSystemService(ClipboardManager::class.java).setPrimaryClip(clip) }
        touch("layer", dy = -45)
        touch("Paste")
        waitForText("S3cret!pw")
        assertTrue(board.layout.keys.none { "S3cret" in it.label })
    }

    @Test
    fun aSelectionIsDeletedOnlyOnceAndTheNextTouchDeletesALetter() {
        instrumentation.runOnMainSync { field.setText("one two"); field.setSelection(4, 7) }
        SystemClock.sleep(SETTLE)
        instrumentation.runOnMainSync { repeat(2) { KeyboardService.running!!.edit(1, "") } }
        waitForText("one")
    }

    @Test
    fun anotherKeyboardTakesOverWithoutACrashAndTheStatisticsAreKept() {
        val store = context.getSharedPreferences("flicky", Context.MODE_PRIVATE)
        val wordsOfToday = { JSONObject(store.getString("settings", "")!!).getJSONArray("days").objects().lastOrNull()?.getInt("words") ?: 0 }
        instrumentation.runOnMainSync { KeyboardService.running!!.brain.stop() }
        val before = wordsOfToday()
        type("tje")
        touch("g", dx = 60)
        waitForText("The ")
        val other = context.getSystemService(InputMethodManager::class.java).inputMethodList.first { it.packageName != context.packageName }
        shell("ime enable ${other.id}")
        shell("ime set ${other.id}")
        waitFor("the end of the keyboard") { KeyboardService.running == null }
        instrumentation.waitForIdleSync()
        assertEquals(before + 1, wordsOfToday())
    }

    @Test
    fun aDragAgainstTheEndOfTheTextLeavesTheTextKnown() {
        type("tje")
        waitForText("Tje")
        touch("g", dx = 40, hold = 600)
        SystemClock.sleep(SETTLE)
        assertEquals(3, field.selectionStart)
        touch("g", dx = 60)
        waitForText("The ")
        instrumentation.runOnMainSync { field.setText("Done. yes"); field.setSelection(0) }
        SystemClock.sleep(SETTLE)
        touch("g", dx = -40, hold = 600)
        SystemClock.sleep(SETTLE)
        type("w")
        waitForText("WDone. yes")
    }

    @Test
    fun aKeyboardThatWasHiddenKnowsWhereTheCursorIsNow() {
        val service = KeyboardService.running!!
        val keyboards = context.getSystemService(InputMethodManager::class.java)
        val hideAndShow = {
            instrumentation.runOnMainSync(service::hide)
            waitFor("the keyboard to hide") { !service.isInputViewShown }
            SystemClock.sleep(SETTLE)
            waitFor("the keyboard") {
                instrumentation.runOnMainSync { keyboards.showSoftInput(field, 0) }
                service.isInputViewShown
            }
            SystemClock.sleep(SETTLE)
        }
        val neighbour = addField()
        instrumentation.runOnMainSync { neighbour.requestFocus() }
        SystemClock.sleep(SETTLE)
        // The field starts with its text selected, as in a window that renames a file.
        instrumentation.runOnMainSync { field.setText("old name"); field.selectAll(); field.requestFocus() }
        SystemClock.sleep(SETTLE)
        type("new")
        waitForText("New")
        hideAndShow()
        touch("back")
        waitForText("Ne")
        hideAndShow()
        instrumentation.runOnMainSync { service.moveCursor(-1) }
        waitFor("the cursor") { field.selectionStart == 1 }
    }

    /** Pins a phrase for a test, and takes it out of the settings of the phone again. */
    private fun withPhrase(phrase: String, use: () -> Unit) {
        val choose = { row: String, option: Int -> instrumentation.runOnMainSync { KeyboardService.running!!.brain.choose(row, option) } }
        try {
            choose("pinsPhrases", 1)
            instrumentation.runOnMainSync { field.setText(phrase); field.setSelection(phrase.length) }
            SystemClock.sleep(SETTLE)
            choose("pin text", 0)
            instrumentation.runOnMainSync { field.setText("") }
            waitFor("the phrase") { phrase in board.options.words }
            use()
        } finally {
            choose("phrase $phrase", 0)
            choose("pinsPhrases", 0)
        }
    }

    @Test
    fun aPhraseIsNotOfferedOverASelectionOfAllTheTextThatIsReportedLate() = withPhrase("on my way") {
        instrumentation.runOnMainSync { field.setText("see you"); field.setSelection(7) }
        waitFor("the text") { board.options.words.none { it == "on my way" } }
        // The field reports nothing during a batch.
        instrumentation.runOnMainSync { field.beginBatchEdit(); KeyboardService.running!!.act("selectAll") }
        SystemClock.sleep(SETTLE)
        val words = board.options.words
        instrumentation.runOnMainSync { field.endBatchEdit() }
        assertTrue("$words", "on my way" !in words)
    }

    @Test
    fun aPhraseIsNotOfferedWhenTheAppDoesNotSayWhatFollowsTheCursor() = withPhrase("on my way") {
        val silent = addField(::SilentField)
        instrumentation.runOnMainSync { silent.inputType = SENTENCES; silent.requestFocus() }
        SystemClock.sleep(SETTLE)
        assertTrue("${board.options.words}", "on my way" !in board.options.words)
        instrumentation.runOnMainSync { field.requestFocus() }
        waitFor("the phrase") { "on my way" in board.options.words }
    }

    /** A field of an app that gives no answer about the text after the cursor. */
    private class SilentField(context: Context) : EditText(context) {
        override fun onCreateInputConnection(info: EditorInfo): InputConnection? =
            super.onCreateInputConnection(info)?.let { object : InputConnectionWrapper(it, false) { override fun getTextAfterCursor(length: Int, flags: Int): CharSequence? = null } }
    }

    @Test
    fun aLateReportDoesNotTakeAStepOfAFastDragBack() {
        val service = KeyboardService.running!!
        instrumentation.runOnMainSync { field.setText("0123456789"); field.setSelection(10) }
        SystemClock.sleep(SETTLE)
        instrumentation.runOnMainSync {
            // The field itself reports nothing during a batch, and here each place comes late.
            field.beginBatchEdit()
            repeat(3) { service.moveCursor(-1) }
            service.onUpdateSelection(10, 10, 9, 9, -1, -1)
            service.moveCursor(-1)
            service.onUpdateSelection(9, 9, 8, 8, -1, -1)
            service.moveCursor(-1)
            field.endBatchEdit()
        }
        waitFor("five steps") { field.selectionStart == 5 }
    }

    @Test
    fun aTapIsBelievedWhereTheCursorWasBeforeWithoutAReport() {
        val service = KeyboardService.running!!
        instrumentation.runOnMainSync { field.setText("abcd"); field.setSelection(2) }
        SystemClock.sleep(SETTLE)
        instrumentation.runOnMainSync {
            field.beginBatchEdit()
            service.edit(0, "x")
            service.edit(1, "")
            field.endBatchEdit()
        }
        SystemClock.sleep(SETTLE)
        instrumentation.runOnMainSync { field.setSelection(3) }
        SystemClock.sleep(SETTLE)
        instrumentation.runOnMainSync { service.moveCursor(-1) }
        waitFor("the cursor") { field.selectionStart == 2 }
    }

    @Test
    fun anotherLanguageOfThePhoneLeavesTheTextKnown() {
        val service = KeyboardService.running!!
        val before = Configuration(service.resources.configuration)
        val speak = { locale: Locale ->
            instrumentation.runOnMainSync {
                val configuration = Configuration(before).apply { setLocale(locale) }
                @Suppress("DEPRECATION")
                service.resources.updateConfiguration(configuration, service.resources.displayMetrics)
                service.onConfigurationChanged(configuration)
            }
            SystemClock.sleep(SETTLE)
        }
        instrumentation.runOnMainSync { field.setText("hello wor"); field.setSelection(9) }
        SystemClock.sleep(SETTLE)
        try {
            speak(Locale.GERMANY)
            assertEquals("Fertig", board.labels.done)
            chooseEnglish()
            SystemClock.sleep(SETTLE)
            type("l")
            waitForText("hello worl")
        } finally {
            speak(before.locales[0])
        }
    }

    @Test
    fun emojiArePickedFromThePanel() {
        val start = SystemClock.uptimeMillis()
        instrumentation.runOnMainSync { KeyboardService.running!!.brain.choose("emoji", 0) }
        Log.i("Flicky", "the emoji open in ${SystemClock.uptimeMillis() - start} ms")
        instrumentation.runOnMainSync { KeyboardService.running!!.brain.choose("done", 0) }
        SystemClock.sleep(SETTLE)
        touch("back", dx = -40)
        waitFor("the emoji") { board.emoji != null }
        SystemClock.sleep(SETTLE)
        val panel = KeyboardService.running!!.panel!!
        val corner = IntArray(2).also(panel::getLocationOnScreen)
        val density = context.resources.displayMetrics.density
        val (x, y) = Pair(corner[0] + 30 * density, corner[1] + (board.stripHeight + 23) * density)
        val down = SystemClock.uptimeMillis()
        send(MotionEvent.ACTION_DOWN, down, x, y)
        send(MotionEvent.ACTION_UP, down, x, y)
        waitFor("an emoji in the text") { field.text.isNotEmpty() }
        touch("back")
        waitFor("an empty field") { field.text.isEmpty() }
        touch("back", dx = -40)
        waitFor("the letters") { board.emoji == null }
    }

    @Test
    fun theKeysFitThePhoneOnItsSideAndKeepWorking() {
        type("on")
        val upright = board.boardHeight
        for (rotation in listOf(UiAutomation.ROTATION_FREEZE_90, UiAutomation.ROTATION_FREEZE_0)) {
            automation.setRotation(rotation)
            SystemClock.sleep(TURN)
            restart(SENTENCES)
            val view = KeyboardService.running!!.panel!!.boardView
            val screen = context.resources.displayMetrics
            assertTrue("${view.height} of ${screen.heightPixels}", view.height < screen.heightPixels * 0.7)
            type("tje")
            touch("g", dx = 60)
            waitForText("The ")
        }
        assertEquals(upright, board.boardHeight)
    }

    @Test
    fun allRowsStayVisibleWhenAnAppOpensAgainOnAPhoneOnItsSide() {
        automation.setRotation(UiAutomation.ROTATION_FREEZE_90)
        repeat(4) {
            instrumentation.runOnMainSync { activity.finish() }
            SystemClock.sleep(TURN / 2)
            openTheField()
            SystemClock.sleep(SETTLE)
            val panel = KeyboardService.running!!.panel!!
            // Before Android 11 the keyboard ends above the navigation bar.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) assertTrue(panel.paddingBottom > 0)
            assertEquals(panel.boardView.height + panel.paddingBottom, panel.height)
        }
    }

    @Test
    fun aPageOfSettingsLeavesTheAppVisible() {
        touch("layer", hold = 700)
        waitFor("the settings") { board.page?.title == "Settings" }
        SystemClock.sleep(SETTLE)
        val panel = KeyboardService.running!!.panel!!
        assertTrue("${panel.boardView.top}", panel.boardView.top > 0)
        assertEquals(panel.boardView.bottom + panel.paddingBottom, panel.height)
        assertTrue("${panel.height}", panel.height < context.resources.displayMetrics.heightPixels * 0.75)
        instrumentation.runOnMainSync { KeyboardService.running!!.brain.choose("done", 0) }
        waitFor("the letters") { board.page == null }
    }

    @Test
    fun theFeedbackRowShowsTheAppBehindTheKeyboard() {
        instrumentation.runOnMainSync { KeyboardService.running!!.brain.choose("app", 0) }
        waitFor("the hidden keyboard") { KeyboardService.running?.panel?.isShown != true }
        assertTrue(activity.hasWindowFocus())
    }

    @Test
    fun theFeedbackRowOpensTheAppFromAnotherOne() {
        instrumentation.runOnMainSync { KeyboardService.running!!.brain.choose("settings", 0) }
        instrumentation.runOnMainSync { KeyboardService.running!!.brain.choose("tab", WORDS_TAB) }
        val row = board.page!!.sections.flatMap { it.rows }.first { it.id == "app" }
        assertEquals("open", row.kind)
        automation.performGlobalAction(AccessibilityService.GLOBAL_ACTION_HOME)
        shell("am start -W -a android.settings.SETTINGS")
        waitFor("another app in front") { !activity.hasWindowFocus() }
        instrumentation.runOnMainSync { KeyboardService.running!!.brain.choose(row.id, 0) }
        waitFor("the app in front") { activity.hasWindowFocus() }
    }

    @Test
    fun aTouchIsAnsweredInTimeForTheNextFrame() {
        val service = checkNotNull(KeyboardService.running)
        val times = mutableListOf<Double>()
        repeat(12) { round ->
            for (letter in "definately") {
                val key = board.layout.keys.first { it.label == "$letter" }
                val frame = board.frame(key, service.panel!!.boardView.width / context.resources.displayMetrics.density)
                instrumentation.runOnMainSync {
                    val start = System.nanoTime()
                    service.down(1000 + round, frame.centerX().toDouble(), (frame.centerY() - board.stripHeight).toDouble(), SystemClock.uptimeMillis())
                    service.up(1000 + round)
                    times += (System.nanoTime() - start) / 1e6
                }
                SystemClock.sleep(25)
            }
            touch("space")
        }
        // The first word warms the code up, and an emulator stops now and then for milliseconds.
        val sorted = times.drop("definately".length).sorted()
        val (middle, slow) = Pair(sorted[sorted.size / 2], sorted[sorted.size * 95 / 100])
        Log.i("Flicky", "a tap takes %.2f ms, 95 of 100 at most %.2f ms".format(middle, slow))
        assertTrue("$slow ms", slow < FRAME)
    }

    private companion object {
        const val SENTENCES = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
        const val SETTLE = 300L
        /** The tab of the settings that has the feedback row. */
        const val WORDS_TAB = 4
        const val TURN = 1500L
        const val PATIENCE = 6000L
        /** Milliseconds between two frames at 120 Hz. */
        const val FRAME = 8.3
    }
}
