package app.flicky.keyboard

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Paint
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.AbsListView
import android.widget.BaseAdapter
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView

/** What the grid of emoji tells the script. */
interface EmojiTarget {
    fun pick(emoji: String)
    fun scrolledTo(group: Int)
}

/** All emoji in one scrolling grid, the last used ones first; the keys around it belong to the board. */
@SuppressLint("ViewConstructor")
class EmojiView(context: Context, groups: List<EmojiGroup>, private val target: EmojiTarget) : ListView(context) {
    private class Emoji(val plain: String, val shown: String)

    private class Line(val group: Int, val cells: List<Emoji>, val isLast: Boolean)

    private val look = Look(context)
    private val groups = Paint().let { paint ->
        groups.map { group -> group.emojis.zip(group.shown, ::Emoji).filter { hasPicture.getOrPut(it.shown) { paint.hasGlyph(it.shown) } } }
    }
    private val lines = Lines()
    private var jumps = 0

    init {
        divider = null
        isVerticalScrollBarEnabled = false
        setSelector(android.R.color.transparent)
        adapter = lines
        setOnScrollListener(object : OnScrollListener {
            override fun onScrollStateChanged(view: AbsListView, state: Int) = Unit
            override fun onScroll(view: AbsListView, first: Int, visible: Int, total: Int) {
                lines.lines.getOrNull(first)?.let { target.scrolledTo(it.group) }
            }
        })
    }

    override fun onSizeChanged(width: Int, height: Int, oldWidth: Int, oldHeight: Int) {
        super.onSizeChanged(width, height, oldWidth, oldHeight)
        val columns = maxOf(1, Math.round(width / look.px(CELL).toFloat()))
        if (width != oldWidth) post { arrange(columns) }
    }

    /** Scrolls to the group whose key was tapped since the last call. */
    fun jumpTo(panel: EmojiPanel) {
        if (panel.jumps == jumps) return
        jumps = panel.jumps
        val line = lines.lines.indexOfFirst { it.group == panel.group }
        if (line >= 0) setSelection(line)
    }

    private fun arrange(columns: Int) {
        lines.columns = columns
        lines.lines = groups.flatMapIndexed { index, emojis ->
            val rows = emojis.chunked(columns)
            rows.mapIndexed { row, cells -> Line(index, cells, row == rows.lastIndex) }
        }
    }

    private inner class Lines : BaseAdapter() {
        var columns = 1
        var lines = emptyList<Line>()
            set(next) {
                field = next
                notifyDataSetChanged()
            }

        override fun getCount(): Int = lines.size
        override fun getItem(position: Int): Any = lines[position]
        override fun getItemId(position: Int): Long = position.toLong()
        override fun isEnabled(position: Int): Boolean = false

        override fun getView(position: Int, old: View?, parent: ViewGroup): View {
            val line = lines[position]
            val row = (old as? LinearLayout)?.takeIf { it.childCount == columns } ?: look.row().apply {
                repeat(columns) { addView(cell(), LinearLayout.LayoutParams(0, look.px(CELL), 1f)) }
            }
            row.setPadding(0, 0, 0, if (line.isLast) look.px(PAUSE) else 0)
            for (index in 0 until columns) {
                val emoji = line.cells.getOrNull(index)
                (row.getChildAt(index) as TextView).apply {
                    text = emoji?.shown.orEmpty()
                    setOnClickListener(emoji?.let { OnClickListener { target.pick(emoji.plain) } })
                    isClickable = emoji != null
                }
            }
            return row
        }

        private fun cell(): TextView = look.text("", EMOJI_SIZE, look.ink).apply { gravity = Gravity.CENTER }
    }

    private companion object {
        /** Older phones have no picture for some emoji; looking at all of them takes longer than a frame. */
        val hasPicture = HashMap<String, Boolean>()
        const val CELL = 46
        /** Between two groups. */
        const val PAUSE = 10
        const val EMOJI_SIZE = 28f
    }
}
