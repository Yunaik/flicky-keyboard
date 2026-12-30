package app.flicky.keyboard

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.system.Os
import android.system.OsConstants
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ListView
import android.widget.TextView
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import kotlin.concurrent.thread
import kotlin.random.Random

private class Letters(val ink: Int, val size: Float)

/** Remembers each text that is drawn. */
private class Written(bitmap: Bitmap) : Canvas(bitmap) {
    val texts = HashMap<String, Letters>()

    override fun drawText(text: CharSequence, start: Int, end: Int, x: Float, y: Float, paint: Paint) {
        texts[text.substring(start, end)] = Letters(paint.color, paint.textSize)
        super.drawText(text, start, end, x, y, paint)
    }
}

private class Touches : TouchTarget {
    val calls = mutableListOf<String>()

    override fun down(id: Int, x: Double, y: Double, milliseconds: Long) { calls += "down $id" }
    override fun move(id: Int, x: Double, y: Double) { calls += "move $id" }
    override fun up(id: Int) { calls += "up $id" }
    override fun cancel() { calls += "cancel" }
    override fun tapBar(index: Int) { calls += "bar $index" }
    override fun tapSearch() { calls += "search" }
}

/** The views with contents that the script seldom gives. */
@RunWith(AndroidJUnit4::class)
class ViewsTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext
    private val density = context.resources.displayMetrics.density
    private val touches = Touches()

    private fun onMain(run: () -> Unit) = instrumentation.runOnMainSync(run)

    private fun boardOf(change: JSONObject.() -> Unit): Board = Board(JSONObject(BOARD).apply(change), null)

    private fun View.place(width: Int, height: Int) {
        measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY))
        layout(0, 0, width, height)
    }

    private fun place(text: String) = JSONObject("""{"label":"$text","text":"$text","icon":"","size":16,"ink":"#111111","color":"#EEEEEE","share":0,"fill":"#CCCCCC","fillsBack":false}""")

    private fun viewOf(board: Board, width: Int): BoardView = BoardView(context, touches).also {
        it.board = board
        it.place(width, it.fullHeight)
    }

    private fun pictureOf(view: View): Pair<Bitmap, Written> {
        val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        return Pair(bitmap, Written(bitmap).also(view::draw))
    }

    private inline fun <reified Kind : View> View.all(): List<Kind> = everyView().filterIsInstance<Kind>()

    private fun View.everyView(): List<View> = listOf(this) + ((this as? ViewGroup)?.let { group -> List(group.childCount, group::getChildAt) }.orEmpty().flatMap { it.everyView() })

    private fun pageOf(title: String, chosen: String): Page {
        val rows = List(40) { """{"id":"row $it","title":"$title $it","value":"$chosen","hint":"","icon":"palette","pictures":[],"kind":"choice","options":["first option","second option","third option","fourth option","last option"]}""" }
        return Page(JSONObject("""{"title":"$title","back":"done","sections":[{"title":"","bars":[],"rows":$rows}]}"""))
    }

    private fun show(page: Page, choose: (String, Int) -> Unit): PageView {
        val labels = Labels(JSONObject("""{"done":"","search":"","forget":""}"""))
        return PageView(context, page, boardOf {}.sheet, labels, { name -> context.assets.open("$name.svg").use(::Picture) }, choose).also { it.settle() }
    }

    @Test
    fun optionsWithPicturesAreTilesInLinesOfFive() = onMain {
        val names = List(7) { "option $it" }
        val row = JSONObject(mapOf("id" to "action", "title" to "Action", "value" to "option 6", "hint" to "", "icon" to "button", "kind" to "choice"))
            .put("options", JSONArray(names)).put("pictures", JSONArray(List(7) { "backspace_tone" }))
        val sections = JSONArray().put(JSONObject(mapOf("title" to "")).put("bars", JSONArray()).put("rows", JSONArray().put(row)))
        val chosen = mutableListOf<String>()
        val view = show(Page(JSONObject(mapOf("title" to "Settings", "back" to "done")).put("sections", sections))) { id, option -> chosen += "$id $option" }
        val tiles = view.everyView().filter { it.contentDescription?.startsWith("option") == true }
        assertEquals(names, tiles.map { "${it.contentDescription}" })
        assertEquals(listOf("option 6"), tiles.filter(View::isSelected).map { "${it.contentDescription}" })
        assertTrue(tiles.maxOf(View::getWidth) - tiles.minOf(View::getWidth) <= 1)
        tiles[3].performClick()
        assertEquals(listOf("action 3"), chosen)
    }

    private fun PageView.settle() = place(Math.round(360 * density), Math.round(300 * density))

    @Test
    fun anotherPageStartsAtItsTopAndTheSamePageStaysInPlace() = onMain {
        val view = show(pageOf("Settings", "first option")) { _, _ -> }
        val list = view.all<ListView>().single()
        list.setSelection(20)
        view.settle()
        view.page = pageOf("Settings", "second option")
        view.settle()
        assertEquals(20, list.firstVisiblePosition)
        // The script draws a page twice when it opens it.
        repeat(2) { view.page = pageOf("Words", "first option") }
        view.settle()
        assertEquals(0, list.firstVisiblePosition)
        assertTrue(view.all<TextView>().any { it.text == "Words 0" })
    }

    private fun PageView.firstLine(): HorizontalScrollView = all<HorizontalScrollView>().first()

    private fun HorizontalScrollView.shows(option: String): Boolean {
        val chip = all<TextView>().first { it.text == option }
        return chip.left >= scrollX && chip.right <= scrollX + width
    }

    @Test
    fun aLineOfOptionsStaysWhereItIsAfterATap() = onMain {
        lateinit var view: PageView
        view = show(pageOf("Settings", "first option")) { _, option -> view.page = pageOf("Settings", listOf("first option", "last option").getOrElse(option / 4) { "" }) }
        assertTrue(view.firstLine().shows("first option") && !view.firstLine().shows("last option"))
        view.firstLine().scrollTo(10_000, 0)
        val place = view.firstLine().scrollX
        view.firstLine().all<TextView>().last().performClick()
        view.settle()
        assertTrue(view.firstLine().all<TextView>().last().isSelected)
        assertEquals(place, view.firstLine().scrollX)
        view.firstLine().scrollTo(0, 0)
        view.page = pageOf("Settings", "last option")
        view.settle()
        assertEquals(0, view.firstLine().scrollX)
        // Every line keeps its own place.
        assertTrue(view.all<HorizontalScrollView>()[1].shows("last option"))
    }

    @Test
    fun aPageOpensWithTheChosenOptionsVisible() = onMain {
        for (option in listOf("first option", "third option", "last option")) {
            assertTrue(option, show(pageOf("Settings", option)) { _, _ -> }.firstLine().shows(option))
        }
    }

    @Test
    fun aLongWordInTheBarGetsSmallerLettersAndIsNotCut() = onMain {
        val random = Random(1)
        val words = List(300) { (1..random.nextInt(11, 17)).map { random.nextInt('a'.code, 'z'.code + 1).toChar() }.joinToString("") }
        for (across in listOf(320, 360, 411)) {
            for (word in words) {
                val board = boardOf { put("bar", JSONArray(listOf(word, "b", "c").map(::place))) }
                val drawn = pictureOf(viewOf(board, Math.round(across * density))).second.texts
                // Smaller letters than these are not readable, so a word that needs them ends with dots.
                val isSmallest = drawn.values.any { it.size == 10f }
                assertTrue("${drawn.keys} at $across dp", word in drawn || isSmallest)
            }
        }
    }

    @Test
    fun aPhotoBehindTheKeysIsSmooth() = onMain {
        val file = File(context.cacheDir, "photo-${System.nanoTime()}")
        val photo = Bitmap.createBitmap(intArrayOf(Color.BLACK, Color.WHITE), 2, 1, Bitmap.Config.ARGB_8888)
        file.outputStream().use { photo.compress(Bitmap.CompressFormat.PNG, 100, it) }
        val board = boardOf { put("photo", file.path).getJSONObject("palette").put("backdrop", "photo") }
        val (bitmap, _) = pictureOf(viewOf(board, 300))
        val shades = (0 until bitmap.width).map { Color.red(bitmap.getPixel(it, bitmap.height / 2)) }.distinct()
        file.delete()
        assertTrue("$shades", shades.size > 4)
    }

    @Test
    fun aPhotoThatDoesNotFitOnThePhoneIsRefusedAndLeavesNoFile() {
        val random = Random(1)
        val photo = Bitmap.createBitmap(IntArray(400 * 400) { random.nextInt() }, 400, 400, Bitmap.Config.ARGB_8888)
        val file = File(context.filesDir, "test-${System.nanoTime()}")
        // Writing fails after the file is open, as on a full disk, because nobody reads the other end.
        Os.mkfifo(file.path, OsConstants.S_IRUSR or OsConstants.S_IWUSR)
        val reader = thread { file.inputStream().close() }
        val refused = assertThrows(IOException::class.java) { store(photo, file) }
        reader.join()
        assertTrue("$refused", refused !is FileNotFoundException)
        assertTrue(!file.exists())
        store(photo, file)
        assertTrue(file.length() > 0)
        file.delete()
    }

    private fun event(action: Int, fingers: Int, flags: Int): MotionEvent {
        val names = Array(fingers) { index -> MotionEvent.PointerProperties().apply { id = index; toolType = MotionEvent.TOOL_TYPE_FINGER } }
        val places = Array(fingers) { index -> MotionEvent.PointerCoords().apply { x = 50f + 100 * index; y = 100 * density } }
        return MotionEvent.obtain(0, 10, action, fingers, names, places, 0, 0, 1f, 1f, 0, 0, 0, flags)
    }

    private fun second(action: Int) = action or (1 shl MotionEvent.ACTION_POINTER_INDEX_SHIFT)

    @Test
    fun aPalmThatTheSystemRejectsTypesNothing() = onMain {
        val view = viewOf(boardOf {}, 400)
        view.dispatchTouchEvent(event(MotionEvent.ACTION_DOWN, 1, 0))
        view.dispatchTouchEvent(event(second(MotionEvent.ACTION_POINTER_DOWN), 2, 0))
        view.dispatchTouchEvent(event(second(MotionEvent.ACTION_POINTER_UP), 2, MotionEvent.FLAG_CANCELED))
        view.dispatchTouchEvent(event(MotionEvent.ACTION_UP, 1, 0))
        assertEquals(listOf("down 1", "down 2", "cancel"), touches.calls)
        touches.calls.clear()
        view.dispatchTouchEvent(event(MotionEvent.ACTION_DOWN, 1, 0))
        view.dispatchTouchEvent(event(second(MotionEvent.ACTION_POINTER_DOWN), 2, 0))
        view.dispatchTouchEvent(event(second(MotionEvent.ACTION_POINTER_UP), 2, 0))
        view.dispatchTouchEvent(event(MotionEvent.ACTION_UP, 1, 0))
        assertEquals(listOf("down 3", "down 4", "up 4", "up 3"), touches.calls)
    }

    @Test
    fun theActionButtonIsReadableWhileItIsPressed() = onMain {
        val inkOf = { isPressed: Boolean, pressed: String ->
            val action = JSONObject("""{"face":{"label":"go","name":"go","icon":"","size":16,"ink":"#FFFFFF","color":"#0000FF"},"width":60,"isPressed":$isPressed}""")
            val board = boardOf { put("action", action).getJSONObject("palette").put("pressed", pressed) }
            pictureOf(viewOf(board, 800)).second.texts.getValue("go").ink
        }
        assertEquals(Color.WHITE, inkOf(false, "#CCCCCC"))
        assertEquals(Color.parseColor("#111111"), inkOf(true, "#CCCCCC"))
        // Without a colour for pressed keys the button stays as it is.
        assertEquals(Color.WHITE, inkOf(true, ""))
    }

    @Test
    fun theFingerFillsAWordFromTheEndWhereItStarted() = onMain {
        for (fillsBack in listOf(false, true)) {
            val board = boardOf { put("bar", JSONArray(listOf(place("mmmmmmmm").put("share", 0.5).put("fill", "#FF0000").put("fillsBack", fillsBack)))) }
            val (bitmap, _) = pictureOf(viewOf(board, Math.round(200 * density)))
            val line = (0 until bitmap.width).filter { bitmap.getPixel(it, Math.round(6 * density)) == Color.RED }
            assertTrue("$fillsBack $line", line.isNotEmpty() && line.all { if (fillsBack) it > bitmap.width / 2 - 2 else it < bitmap.width / 2 + 2 })
        }
    }

    @Test
    fun talkBackKnowsTheKeysAndTheWordsOfTheBarAndPressesThem() = onMain {
        val pressed = mutableListOf<String>()
        val layout = JSONObject("""{"columns":2,"rows":1,"keys":[{"kind":"letter","label":"q","x":0,"y":0,"w":1},{"kind":"back","label":"back","x":1,"y":0,"w":1}]}""")
        val faces = JSONArray(listOf("Q", "Delete").map { JSONObject("""{"label":"$it","name":"$it","icon":"","size":16,"ink":"#111111","color":""}""") })
        val board = boardOf { put("layout", layout).put("faces", faces).put("bar", JSONArray(listOf(place("Hello").put("text", "Hello →")))) }
        val spoken = SpokenKeys(context, { pressed += it.label }, { pressed += "bar $it" })
        spoken.show(board, 400)
        val spots = List(spoken.childCount, spoken::getChildAt)
        assertEquals(listOf("Hello", "Q", "Delete"), spots.map { "${it.contentDescription}" })
        spots.forEach { it.performAccessibilityAction(AccessibilityNodeInfo.ACTION_CLICK, null) }
        assertEquals(listOf("bar 0", "q", "back"), pressed)
        val words = JSONArray(listOf("world", "word", "would").map(::place))
        // The script leaves out the keys while they stay the same.
        val next = { strip: Int -> Board(JSONObject(BOARD).apply { listOf("layout", "faces").forEach(::remove) }.put("bar", words).put("stripHeight", strip), board) }
        spoken.show(next(40), 400)
        assertEquals(listOf("world", "word", "would", "Q", "Delete"), List(5) { "${spoken.getChildAt(it).contentDescription}" })
        // TalkBack keeps its place on a key only while the key has the same view.
        assertEquals(spots.drop(1), listOf(spoken.getChildAt(3), spoken.getChildAt(4)))
        spoken.show(next(30), 400)
        assertEquals(List(2) { Math.round((30 + board.palette.gap) * density) }, List(2) { (spoken.getChildAt(3 + it).layoutParams as FrameLayout.LayoutParams).topMargin })
    }

    @Test
    fun talkBackDoesNotReadOutAKeyWithoutAName() = onMain {
        val layout = JSONObject("""{"columns":2,"rows":1,"keys":[{"kind":"letter","label":"q","x":0,"y":0,"w":1},{"kind":"back","label":"back","x":1,"y":0,"w":1}]}""")
        val spoken = SpokenKeys(context, {}, {})
        for ((name, isRead) in listOf("" to false, "q" to true, "" to false)) {
            val faces = JSONArray(listOf(name, "Delete").map { JSONObject("""{"label":"q","name":"$it","icon":"","size":16,"ink":"#111111","color":""}""") })
            spoken.show(boardOf { put("layout", layout).put("faces", faces) }, 400)
            assertEquals(name, "${spoken.getChildAt(0).contentDescription}")
            assertEquals(listOf(isRead, true), List(2) { spoken.getChildAt(it).isImportantForAccessibility })
        }
    }

    @Test
    fun theChosenTabComesIntoView() = onMain {
        val pageOn = { chosen: Int -> Page(JSONObject("""{"title":"Settings","back":"done","tabs":{"names":["Appearance","Keys","Touch","Typing","My own words","Statistics"],"chosen":$chosen},"sections":[]}""")) }
        val view = show(pageOn(0)) { _, _ -> }
        for (chosen in listOf(5, 0, 4)) {
            view.page = pageOn(chosen)
            view.settle()
            val line = view.all<HorizontalScrollView>().single()
            val tab = view.all<TextView>().single { it.isSelected }
            assertTrue("$chosen ${line.scrollX}", tab.left >= line.scrollX && tab.right <= line.scrollX + line.width)
        }
    }

    @Test
    fun aTapOnATabOrAThemeChoosesIt() = onMain {
        val chosen = mutableListOf<String>()
        val tile = """{"id":"theme teal","title":"Teal","isChosen":true,"board":["#FFFFFF","#EEEEEE"],"key":"","special":"#CCCCCC","accent":"#0B7285","ink":"#111111","radius":9}"""
        val page = Page(JSONObject("""{"title":"Theme","back":"done","tabs":{"names":["Neutral","Accent"],"chosen":1},"sections":[{"title":"","bars":[],"rows":[],"tiles":[$tile]}]}"""))
        val view = show(page) { row, option -> chosen += "$row $option" }
        view.all<TextView>().first { it.text == "Neutral" }.performClick()
        (view.all<TextView>().first { it.text == "Teal" }.parent as View).performClick()
        assertEquals(listOf("tab 0", "theme teal 0"), chosen)
        pictureOf(view)
    }

    private companion object {
        const val BOARD = """{
            "palette":{"board":["#101010","#101010"],"backdrop":"","shade":0,"band":"","pressed":"#CCCCCC","ink":"#111111","quiet":"#555555","edge":"","gap":2,"radius":4,"depth":0},
            "layout":{"columns":1,"rows":1,"keys":[]},"faces":[],"photo":"","pressed":-1,"options":{"words":[],"index":0},"notice":"","bar":[],"pageHeight":0,
            "sheet":{"isDark":false,"ground":"#EEEEEE","card":"#FFFFFF","ink":"#111111","quiet":"#555555","chip":"#DDDDDD","accent":"#0B7285","onAccent":"#FFFFFF"},
            "left":0,"right":0,"stripHeight":40,"boardHeight":200,"lift":0,"bandRow":-1,
            "labels":{"done":"","search":"","forget":""}
        }"""
    }
}
