package app.flicky.keyboard

import android.annotation.SuppressLint
import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.BaseAdapter
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.Switch

/** A picture in one colour inside its padding. */
@SuppressLint("ViewConstructor")
private class IconView(context: Context, private val picture: Picture, private val ink: Int) : View(context) {
    override fun onDraw(canvas: Canvas) {
        val frame = RectF(paddingLeft.toFloat(), paddingTop.toFloat(), (width - paddingRight).toFloat(), (height - paddingBottom).toFloat())
        picture.draw(canvas, frame, ink)
    }
}

/** The keys of a theme as a small picture; one without key shapes shows its letters. */
@SuppressLint("ViewConstructor")
private class TilePicture(context: Context, private val tile: Page.Tile, private val ring: Int) : View(context) {
    private val density = resources.displayMetrics.density
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)

    private fun fill(canvas: Canvas, frame: RectF, radius: Float, color: Int) {
        paint.color = color
        canvas.drawRoundRect(frame, radius, radius, paint)
    }

    override fun onDraw(canvas: Canvas) {
        canvas.scale(density, density)
        val whole = RectF(0f, 0f, width / density, height / density)
        if (tile.isChosen) fill(canvas, whole, CORNER + RING, ring)
        val board = RectF(whole).apply { inset(RING, RING) }
        val (top, bottom) = tile.board
        paint.shader = LinearGradient(0f, board.top, 0f, board.bottom, top, bottom, Shader.TileMode.CLAMP)
        canvas.drawRoundRect(board, CORNER, CORNER, paint)
        paint.shader = null
        ROWS.forEachIndexed { row, widths -> drawRow(canvas, board, row, widths) }
    }

    private fun drawRow(canvas: Canvas, board: RectF, row: Int, widths: List<Int>) {
        val (unit, height) = Pair((board.width() - 12) / 10, (board.height() - 14) / ROWS.size)
        var x = board.centerX() - widths.sum() * unit / 2
        val y = board.top + 7 + row * height
        widths.forEachIndexed { at, width ->
            val isSide = row > 1 && (at == 0 || at == widths.lastIndex)
            val color = if (row == ROWS.lastIndex && at == widths.lastIndex) tile.accent else if (isSide) tile.special else tile.key
            val frame = RectF(x + 1, y + 1.5f, x + width * unit - 1, y + height - 1.5f)
            if (color != null) fill(canvas, frame, minOf(5f, tile.radius / 3), color)
            else fill(canvas, RectF(frame.centerX() - 1, frame.centerY() - 2.5f, frame.centerX() + 1, frame.centerY() + 2.5f), 0f, tile.ink)
            x += width * unit
        }
    }

    private companion object {
        /** Widths in keys, from the first row to the last; the last key is the action button. */
        val ROWS = listOf(List(10) { 1 }, List(9) { 1 }, List(9) { 1 }, listOf(1, 6, 2))
        const val CORNER = 10f
        const val RING = 3f
    }
}

/** A page of settings, statistics, themes or words, in the colours of the keyboard. */
@SuppressLint("ViewConstructor")
class PageView(context: Context, page: Page, sheet: Sheet, private val labels: Labels, private val picture: (String) -> Picture, private val choose: (String, Int) -> Unit) : LinearLayout(context) {
    private sealed interface Item {
        class Title(val text: String) : Item
        class Bars(val bars: List<Page.Bar>) : Item
        class Row(val row: Page.Row) : Item
        class Tiles(val tiles: List<Page.Tile>) : Item
    }

    private var look = Look(context, sheet)
    private val header = look.row()
    private val adapter = Items()
    /** How far each line of options is scrolled, by the row's name, because the list makes its rows again at each draw. */
    private val places = HashMap<String, Int>()

    var sheet = sheet
        set(next) {
            if (next == field) return
            field = next
            look = Look(context, next)
        }

    /** The list keeps its place while the page has the same title and tab. */
    var page = page
        set(next) {
            val isAnother = next.title != field.title || next.tabs?.chosen != field.tabs?.chosen
            // Another tab comes into view, wherever the tabs were scrolled to.
            if (isAnother) places.remove(TAB)
            field = next
            show()
            // The list would stay at the row that it showed, and only a new adapter makes it forget.
            if (isAnother) list.adapter = adapter
        }

    private val list = ListView(context).apply {
        divider = null
        clipToPadding = false
        setPadding(look.px(12), 0, look.px(12), look.px(12))
        setSelector(android.R.color.transparent)
    }

    init {
        orientation = VERTICAL
        isClickable = true
        addView(header, LayoutParams(MATCH, look.px(48)))
        addView(list, LayoutParams(MATCH, 0, 1f))
        list.adapter = adapter
        show()
    }

    private fun show() {
        setBackgroundColor(look.ground)
        header.removeAllViews()
        header.addView(page.tabs?.let(::tabs) ?: heading(), LayoutParams(0, MATCH, 1f))
        header.addView(done(), LayoutParams(WRAP, MATCH))
        adapter.items = page.sections.flatMap { section ->
            listOfNotNull(
                section.title.takeIf(String::isNotEmpty)?.let(Item::Title), section.bars.takeIf(List<*>::isNotEmpty)?.let(Item::Bars),
            ) + section.rows.map(Item::Row) + section.tiles.chunked(TILES).map(Item::Tiles)
        }
    }

    private fun done(): View = look.text(labels.done, 16f, look.accent).apply {
        typeface = Typeface.DEFAULT_BOLD
        gravity = Gravity.CENTER
        minWidth = look.px(DONE_WIDTH)
        setOnClickListener { choose(page.back, 0) }
    }

    private fun heading(): View = look.text(page.title, 17f, look.ink).apply {
        typeface = Typeface.DEFAULT_BOLD
        gravity = Gravity.CENTER
        setPadding(look.px(DONE_WIDTH), 0, 0, 0)
    }

    /** The parts of the page stand in the place of its title. */
    private fun tabs(tabs: Page.Tabs): View {
        val line = look.row().apply { setPadding(look.px(12), 0, look.px(12), 0) }
        tabs.names.forEachIndexed { index, name ->
            val isChosen = index == tabs.chosen
            val tab = look.text(name, 15f, if (isChosen) look.ink else look.quiet).apply {
                gravity = Gravity.CENTER
                minHeight = look.px(40)
                setPadding(look.px(13), 0, look.px(13), 0)
                if (isChosen) background = look.rounded((look.ink and 0xFFFFFF) or TAB_ALPHA, 20)
                isSelected = isChosen
                setOnClickListener { choose(TAB, index) }
            }
            line.addView(tab)
        }
        return OptionLine(TAB, tabs.chosen, line).apply { isFillViewport = true }
    }

    private inner class Items : BaseAdapter() {
        var items = emptyList<Item>()
            set(next) {
                field = next
                notifyDataSetChanged()
            }

        override fun getCount(): Int = items.size
        override fun getItem(position: Int): Any = items[position]
        override fun getItemId(position: Int): Long = position.toLong()
        override fun isEnabled(position: Int): Boolean = false

        // The list only makes views that are on the screen, so a page with thousands of words opens at once.
        override fun getView(position: Int, old: View?, parent: ViewGroup): View = when (val item = items[position]) {
            is Item.Title -> look.text(item.text, 13f, look.quiet).apply { setPadding(look.px(12), look.px(14), look.px(12), look.px(6)) }
            is Item.Bars -> carded(bars(item.bars))
            is Item.Row -> carded(rowView(item.row))
            is Item.Tiles -> tiles(item.tiles)
        }
    }

    private fun tiles(tiles: List<Page.Tile>): View = look.row().apply {
        setPadding(0, look.px(4), 0, look.px(8))
        repeat(TILES) { at -> addView((tiles.getOrNull(at)?.let(::tile) ?: View(context)).wide()) }
    }

    private fun tile(tile: Page.Tile): View = look.column().apply {
        setPadding(look.px(3), 0, look.px(3), 0)
        addView(TilePicture(context, tile, look.accent), LayoutParams(MATCH, look.px(TILE_HEIGHT)))
        val name = look.text(tile.title, 14f, look.ink).apply {
            gravity = Gravity.CENTER
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            if (tile.isChosen) typeface = Typeface.DEFAULT_BOLD
        }
        addView(name, LayoutParams(MATCH, WRAP))
        contentDescription = tile.title
        isSelected = tile.isChosen
        setOnClickListener { choose(tile.id, 0) }
    }

    private fun carded(content: View): View = FrameLayout(context).apply {
        setPadding(0, look.px(2), 0, look.px(2))
        content.background = look.rounded(look.card, 12)
        content.setPadding(look.px(14), look.px(10), look.px(14), look.px(10))
        addView(content, FrameLayout.LayoutParams(MATCH, WRAP))
    }

    private fun rowView(row: Page.Row): View {
        val shown = if (row.icon.isEmpty()) explained(row) else withIcon(row)
        return if (row.kind == "open") shown.tapped(row) else shown
    }

    private fun withIcon(row: Page.Row): View {
        val tile = IconView(context, picture(row.icon), look.accent).apply {
            background = look.rounded(look.accent and TINT, 9)
            setPadding(look.px(6), look.px(6), look.px(6), look.px(6))
        }
        return look.row().apply {
            gravity = Gravity.TOP
            addView(tile, LayoutParams(look.px(TILE), look.px(TILE)).apply { marginEnd = look.px(12) })
            addView(explained(row).wide())
        }
    }

    private fun explained(row: Page.Row): View {
        val content = when (row.kind) {
            "switch" -> toggle(row)
            "choice" -> if (row.pictures.isEmpty()) choices(row) else pictures(row)
            "info" -> look.row(name(row), look.text(row.value, 15f, look.quiet))
            "open" -> look.row(name(row), look.text("${row.value}  ›", 15f, look.quiet))
            "word" -> look.row(name(row), look.text("✕", 15f, look.danger)).tapped(row).apply { contentDescription = "${labels.forget}: ${row.title}" }
            else -> error("${row.kind} is no kind of row")
        }
        if (row.hint.isEmpty()) return content
        val hint = look.text(row.hint, 13f, look.quiet).apply { setPadding(0, look.px(6), 0, 0) }
        return look.column().apply {
            addView(content)
            addView(hint)
        }
    }

    private fun name(row: Page.Row): View = look.text(row.title, 16f, look.ink).wide()

    private fun View.tapped(row: Page.Row): View = apply {
        minimumHeight = look.px(44)
        setOnClickListener { choose(row.id, 0) }
    }

    @SuppressLint("UseSwitchCompatOrMaterialCode")
    private fun toggle(row: Page.Row): View = Switch(context).apply {
        text = row.title
        textSize = 16f
        setTextColor(look.ink)
        minHeight = look.px(36)
        val states = arrayOf(intArrayOf(android.R.attr.state_checked), intArrayOf())
        thumbTintList = ColorStateList(states, intArrayOf(look.accent, look.quiet))
        trackTintList = ColorStateList(states, intArrayOf(look.accent, look.quiet)).withAlpha(TRACK_ALPHA)
        isChecked = row.value == row.options.last()
        setOnCheckedChangeListener { _, isOn -> choose(row.id, if (isOn) 1 else 0) }
    }

    /** A tile for each option, in lines of the same length. */
    private fun pictures(row: Page.Row): View = look.column().apply {
        addView(look.text(row.title, 16f, look.ink))
        val columns = minOf(MOST_COLUMNS, row.options.size)
        row.options.indices.chunked(columns).forEach { indexes ->
            val line = look.row()
            repeat(columns) { at -> line.addView((indexes.getOrNull(at)?.let { option(row, it) } ?: View(context)).wide()) }
            addView(line)
        }
    }

    private fun option(row: Page.Row, index: Int): View {
        val isChosen = row.options[index] == row.value
        val ink = if (isChosen) look.onAccent else look.ink
        val name = look.text(row.options[index], 11f, ink).apply {
            gravity = Gravity.CENTER
            isSingleLine = true
            ellipsize = TextUtils.TruncateAt.END
        }
        val tile = look.column().apply {
            gravity = Gravity.CENTER
            background = look.rounded(if (isChosen) look.accent else look.fill, 12)
            setPadding(look.px(2), look.px(9), look.px(2), look.px(7))
            addView(IconView(context, picture(row.pictures[index]), ink), LayoutParams(look.px(22), look.px(22)))
            addView(name, LayoutParams(MATCH, WRAP))
            contentDescription = row.options[index]
            isSelected = isChosen
            setOnClickListener { choose(row.id, index) }
        }
        return FrameLayout(context).apply {
            setPadding(look.px(3), look.px(6), look.px(3), 0)
            addView(tile, FrameLayout.LayoutParams(MATCH, WRAP))
        }
    }

    /** The options stand in one line that scrolls sideways when they are longer. */
    private fun choices(row: Page.Row): View = look.column().apply {
        addView(look.text(row.title, 16f, look.ink))
        val line = look.row()
        row.options.forEachIndexed { index, option ->
            val chip = look.button(option, option == row.value) { choose(row.id, index) }
            chip.isSelected = option == row.value
            line.addView(chip, LayoutParams(WRAP, WRAP).apply { marginEnd = look.px(8) })
        }
        addView(OptionLine(row.id, row.options.indexOf(row.value), line).apply { setPadding(0, look.px(8), 0, 0) })
    }

    /** Starts where the user left it, or else with the chosen option in the middle. */
    private inner class OptionLine(private val id: String, private val chosen: Int, private val line: LinearLayout) : HorizontalScrollView(context) {
        init {
            isHorizontalScrollBarEnabled = false
            addView(line)
            setOnScrollChangeListener { _, x, _, _, _ -> places[id] = x }
        }

        override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
            super.onLayout(changed, left, top, right, bottom)
            if (changed) scrollTo(places[id] ?: middleOfChosen(), 0)
        }

        private fun middleOfChosen(): Int = line.getChildAt(chosen)?.let { (it.left + it.right - width) / 2 } ?: 0
    }

    private fun bars(bars: List<Page.Bar>): View = look.row().apply {
        gravity = Gravity.BOTTOM
        val most = maxOf(1, bars.maxOf { it.value })
        bars.forEachIndexed { index, bar ->
            val column = look.column().apply { gravity = Gravity.CENTER_HORIZONTAL }
            column.addView(look.text(bar.value.toString(), 11f, look.ink))
            val block = View(context).apply {
                background = look.rounded(look.accent, 4)
                alpha = if (index == bars.lastIndex) 1f else 0.45f
            }
            val height = maxOf(3, BAR_HEIGHT * bar.value / most)
            column.addView(block, LayoutParams(MATCH, look.px(height)).apply { setMargins(look.px(4), look.px(3), look.px(4), look.px(3)) })
            column.addView(look.text(bar.label, 11f, look.quiet))
            addView(column.wide())
        }
    }

    private companion object {
        const val BAR_HEIGHT = 64
        const val MOST_COLUMNS = 5
        const val TILE = 32
        /** Leaves an eighth of the opacity. */
        const val TINT = 0x20FFFFFF
        const val DONE_WIDTH = 76
        /** CHOOSE_TAB in page.ts. */
        const val TAB = "tab"
        const val TAB_ALPHA = 0x21000000
        const val TRACK_ALPHA = 110
        const val TILES = 3
        const val TILE_HEIGHT = 72
        const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
        const val WRAP = ViewGroup.LayoutParams.WRAP_CONTENT
    }
}
