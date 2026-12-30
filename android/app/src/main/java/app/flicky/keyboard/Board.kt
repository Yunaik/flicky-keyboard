package app.flicky.keyboard

import android.graphics.Color
import android.graphics.RectF
import org.json.JSONArray
import org.json.JSONObject

fun JSONArray.objects(): List<JSONObject> = List(length(), ::getJSONObject)

fun JSONArray.strings(): List<String> = List(length(), ::getString)

private fun JSONObject.part(name: String): JSONObject? = if (isNull(name)) null else getJSONObject(name)

private fun JSONObject.float(name: String): Float = getDouble(name).toFloat()

/** "#RRGGBB" or "rgba(r, g, b, a)" from theme.ts, or null for an empty text, which is not drawn. */
fun colourOf(text: String): Int? {
    if (text.isEmpty()) return null
    if (text.startsWith("#")) return Color.parseColor(text)
    val parts = text.substringAfter('(').substringBefore(')').split(',').map { it.trim().toFloat() }
    return Color.argb((parts[3] * 255).toInt(), parts[0].toInt(), parts[1].toInt(), parts[2].toInt())
}

class Palette(json: JSONObject) {
    val board = json.getJSONArray("board").strings().map { checkNotNull(colourOf(it)) }
    val backdrop: String = json.getString("backdrop")
    val shade = json.float("shade")
    val band = colourOf(json.getString("band"))
    val pressed = colourOf(json.getString("pressed"))
    val ink = checkNotNull(colourOf(json.getString("ink")))
    val quiet = checkNotNull(colourOf(json.getString("quiet")))
    val edge = colourOf(json.getString("edge"))
    val gap = json.float("gap")
    val radius = json.float("radius")
    val depth = json.float("depth")
}

class Key(json: JSONObject) {
    val kind: String = json.getString("kind")
    val label: String = json.getString("label")
    val x = json.float("x")
    val y = json.float("y")
    val w = json.float("w")
}

class Layout(json: JSONObject) {
    val columns = json.float("columns")
    val rows = json.float("rows")
    val keys = json.getJSONArray("keys").objects().map(::Key)
}

class Face(json: JSONObject) {
    val label: String = json.getString("label")
    /** Empty for a key that TalkBack must not read out. */
    val name: String = json.getString("name")
    val icon: String = json.getString("icon")
    val size = json.float("size")
    val ink = colourOf(json.getString("ink"))
    val color = colourOf(json.getString("color"))
}

data class Options(val words: List<String>, val index: Int)

/** One place of the strip; `Place` in bar.ts describes the fields. */
class Place(json: JSONObject) {
    val text: String = json.getString("text")
    /** What TalkBack says, or an empty text. */
    val name: String = json.getString("name")
    val icon: String = json.getString("icon")
    val size = json.float("size")
    val ink = checkNotNull(colourOf(json.getString("ink")))
    val color = colourOf(json.getString("color"))
    val share = json.float("share")
    val fill = colourOf(json.getString("fill"))
    val isChosen = json.getBoolean("isChosen")
    val hasRoom = json.getBoolean("hasRoom")
}

/** The colours of the pages; `Sheet` in theme.ts describes the fields. */
data class Sheet(val isDark: Boolean, val ground: Int, val card: Int, val ink: Int, val quiet: Int, val chip: Int, val accent: Int, val onAccent: Int)

private fun sheetOf(json: JSONObject): Sheet {
    val color = { name: String -> checkNotNull(colourOf(json.getString(name))) }
    return Sheet(json.getBoolean("isDark"), color("ground"), color("card"), color("ink"), color("quiet"), color("chip"), color("accent"), color("onAccent"))
}

data class PopUp(val label: String, val left: Float, val top: Float, val width: Float, val height: Float)

/** The button at the right end of the strip. */
class ActionButton(json: JSONObject) {
    val face = Face(json.getJSONObject("face"))
    val width = json.float("width")
    val isPressed = json.getBoolean("isPressed")
}

/** The field at the top of the strip; the found emoji are below it. */
data class Search(val text: String, val height: Float)

/** The emoji among the keys of their panel; `EmojiPanel` in controller.ts describes the fields. */
data class EmojiPanel(val group: Int, val jumps: Int, val left: Float, val width: Float, val height: Float)

private fun emojiPanel(json: JSONObject): EmojiPanel = json.getJSONObject("grid").let {
    EmojiPanel(json.getInt("group"), json.getInt("jumps"), it.float("left"), it.float("width"), it.float("height"))
}

/** What the views say in the user's language. */
class Labels(json: JSONObject) {
    val done: String = json.getString("done")
    val search: String = json.getString("search")
    val forget: String = json.getString("forget")
}

/** What the shared script wants on the screen, in dp; `View` in controller.ts describes the fields. */
class Board(json: JSONObject, previous: Board?) {
    // The script leaves these out while they stay the same.
    val palette: Palette = json.optJSONObject("palette")?.let(::Palette) ?: checkNotNull(previous).palette
    val layout: Layout = json.optJSONObject("layout")?.let(::Layout) ?: checkNotNull(previous).layout
    val faces: List<Face> = json.optJSONArray("faces")?.objects()?.map(::Face) ?: checkNotNull(previous).faces
    val photo: String = json.getString("photo")
    /** The index of the touched key, or -1. */
    val pressed = json.getInt("pressed")
    val options = json.getJSONObject("options").let { Options(it.getJSONArray("words").strings(), it.getInt("index")) }
    val notice: String = json.getString("notice")
    val bar = json.getJSONArray("bar").objects().map(::Place)
    val sheet = sheetOf(json.getJSONObject("sheet"))
    val popUp = json.part("popUp")?.let { PopUp(it.getString("label"), it.float("left"), it.float("top"), it.float("width"), it.float("height")) }
    val left = json.float("left")
    val right = json.float("right")
    val stripHeight = json.float("stripHeight")
    val boardHeight = json.float("boardHeight")
    val lift = json.float("lift")
    val bandRow = json.getInt("bandRow")
    val action = json.part("action")?.let(::ActionButton)
    /** Covers the strip and the keys. */
    val page = json.part("page")?.let(::Page)
    /** The height of the page when it stands above the strip, or 0. */
    val pageHeight = json.float("pageHeight")
    val emoji = json.part("emoji")?.let(::emojiPanel)
    val search = json.part("search")?.let { Search(it.getString("text"), it.float("height")) }

    val labels = Labels(json.getJSONObject("labels"))

    val height get() = stripHeight + boardHeight + lift

    /** The part of the strip for words, beside the action button. */
    fun wordsWidth(width: Float): Float = width - (action?.width ?: 0f)

    /** The place of a key below the strip. */
    fun frame(key: Key, width: Float): RectF {
        val unit = (width - left - right) / layout.columns
        val row = boardHeight / layout.rows
        val (x, y) = Pair(left + key.x * unit, stripHeight + key.y * row)
        return RectF(x, y, x + key.w * unit, y + row).apply { inset(palette.gap, palette.gap) }
    }

    /** True when only the highlight, the pop-up or the strip differs. */
    fun hasSameKeys(other: Board): Boolean =
        palette === other.palette && layout === other.layout && faces === other.faces && photo == other.photo &&
            listOf(left, right, stripHeight, boardHeight, lift) == listOf(other.left, other.right, other.stripHeight, other.boardHeight, other.lift) &&
            bandRow == other.bandRow
}

/** A scrolling page in place of the keys; `Page` in page.ts describes the fields. */
class Page(json: JSONObject) {
    class Row(json: JSONObject) {
        val id: String = json.getString("id")
        val title: String = json.getString("title")
        val value: String = json.getString("value")
        /** What the row does, or an empty text. */
        val hint: String = json.getString("hint")
        val kind: String = json.getString("kind")
        val options = json.getJSONArray("options").strings()
        /** The name of a picture, or an empty text. */
        val icon: String = json.getString("icon")
        /** One for each option, or none. */
        val pictures = json.getJSONArray("pictures").strings()
    }

    class Bar(json: JSONObject) {
        val label: String = json.getString("label")
        val value = json.getInt("value")
    }

    /** A theme as a small picture of its keys. */
    class Tile(json: JSONObject) {
        val id: String = json.getString("id")
        val title: String = json.getString("title")
        val isChosen = json.getBoolean("isChosen")
        val board = json.getJSONArray("board").strings().map { checkNotNull(colourOf(it)) }
        val key = colourOf(json.getString("key"))
        val special = colourOf(json.getString("special"))
        val accent = checkNotNull(colourOf(json.getString("accent")))
        val ink = checkNotNull(colourOf(json.getString("ink")))
        val radius = json.float("radius")
    }

    class Tabs(json: JSONObject) {
        val names = json.getJSONArray("names").strings()
        val chosen = json.getInt("chosen")
    }

    class Section(json: JSONObject) {
        val title: String = json.getString("title")
        val bars = json.getJSONArray("bars").objects().map(::Bar)
        val rows = json.getJSONArray("rows").objects().map(::Row)
        val tiles = json.optJSONArray("tiles")?.objects()?.map(::Tile).orEmpty()
    }

    val title: String = json.getString("title")
    val back: String = json.getString("back")
    val sections = json.getJSONArray("sections").objects().map(::Section)
    /** They stand in the place of the title. */
    val tabs = json.part("tabs")?.let(::Tabs)
}

class EmojiGroup(json: JSONObject) {
    val name: String = json.getString("name")
    val emojis = json.getJSONArray("emojis").strings()
    /** The same emoji in the user's skin tone. */
    val shown = json.getJSONArray("shown").strings()
}
