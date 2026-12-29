package app.flicky.keyboard

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Paint
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.widget.AbsListView
import android.widget.BaseAdapter
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView

/** What the emoji panel does with a tap. */
interface EmojiTarget {
    fun pick(emoji: String)
    fun letters()
    fun search()
    fun delete()
}

/** A search field, all emoji in one scrolling grid, and below it ABC, a tab for each group and backspace. */
@SuppressLint("ViewConstructor")
class EmojiView(context: Context, groups: List<EmojiGroup>, private val labels: Labels, private val target: EmojiTarget) : LinearLayout(context) {
    private class Emoji(val plain: String, val shown: String)

    private sealed interface Line {
        val group: Int

        class Heading(override val group: Int, val text: String) : Line
        class Cells(override val group: Int, val cells: List<Emoji>) : Line
    }

    private val look = Look(context)
    private val names = groups.map(EmojiGroup::name)
    private val groups = Paint().let { paint ->
        groups.map { group -> group.emojis.zip(group.shown, ::Emoji).filter { hasPicture.getOrPut(it.shown) { paint.hasGlyph(it.shown) } } }
    }
    private val tabs = groups.map { group -> tab(iconOf(group)) }
    private val lines = Lines()
    private val list = ListView(context).apply {
        divider = null
        setSelector(android.R.color.transparent)
        adapter = lines
    }
    private val deleting = object : Runnable {
        override fun run() {
            target.delete()
            postDelayed(this, REPEAT_PAUSE)
        }
    }

    init {
        orientation = VERTICAL
        setBackgroundColor(look.ground)
        isClickable = true
        setPadding(look.px(6), look.px(8), look.px(6), 0)
        val field = look.text("🔍  ${labels.search}", 15f, look.quiet).apply {
            background = look.rounded(look.fill, 10)
            gravity = Gravity.CENTER_VERTICAL
            setPadding(look.px(12), 0, look.px(12), 0)
            setOnClickListener { target.search() }
        }
        addView(field, LayoutParams(MATCH, look.px(36)))
        addView(list, LayoutParams(MATCH, 0, 1f))
        addView(bar(), LayoutParams(MATCH, look.px(44)))
        tabs.forEachIndexed { index, tab ->
            tab.contentDescription = names[index]
            tab.setOnClickListener { scrollTo(index) }
        }
        list.setOnScrollListener(object : AbsListView.OnScrollListener {
            override fun onScrollStateChanged(view: AbsListView, state: Int) = Unit
            override fun onScroll(view: AbsListView, first: Int, visible: Int, total: Int) {
                lines.lines.getOrNull(first)?.let { mark(it.group) }
            }
        })
    }

    override fun onSizeChanged(width: Int, height: Int, oldWidth: Int, oldHeight: Int) {
        super.onSizeChanged(width, height, oldWidth, oldHeight)
        val columns = maxOf(1, Math.round(width / look.px(CELL).toFloat()))
        if (width != oldWidth) post { arrange(columns) }
    }

    override fun onDetachedFromWindow() {
        super.onDetachedFromWindow()
        removeCallbacks(deleting)
    }

    private fun arrange(columns: Int) {
        lines.columns = columns
        lines.lines = groups.flatMapIndexed { index, emojis ->
            if (emojis.isEmpty()) emptyList() else listOf(Line.Heading(index, names[index])) + emojis.chunked(columns).map { Line.Cells(index, it) }
        }
    }

    private fun iconOf(group: EmojiGroup): String = if (group.name == names[0]) "🕘" else group.emojis.first()

    private fun tab(icon: String): TextView = look.text(icon, 17f, look.ink).apply { gravity = Gravity.CENTER }

    @SuppressLint("ClickableViewAccessibility")
    private fun bar(): View {
        val letters = tab("ABC").apply {
            textSize = 15f
            contentDescription = labels.letters
            setOnClickListener { target.letters() }
        }
        val delete = tab("⌫").apply {
            contentDescription = labels.remove
            setOnClickListener { target.delete() }
            setOnTouchListener { view, event -> deleteTouched(view, event) }
        }
        return look.row().apply {
            addView(letters, LayoutParams(look.px(48), MATCH))
            tabs.forEach { addView(it, LayoutParams(0, MATCH, 1f)) }
            addView(delete, LayoutParams(look.px(48), MATCH))
        }
    }

    private fun deleteTouched(view: View, event: MotionEvent): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                view.performClick()
                postDelayed(deleting, REPEAT_DELAY)
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> removeCallbacks(deleting)
        }
        return true
    }

    private fun scrollTo(group: Int) {
        val line = lines.lines.indexOfFirst { it.group == group }
        if (line >= 0) list.setSelection(line)
    }

    private fun mark(group: Int) {
        tabs.forEachIndexed { index, tab -> tab.background = if (index == group) look.rounded(look.fill, 10) else null }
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
        override fun getViewTypeCount(): Int = 2
        override fun getItemViewType(position: Int): Int = if (lines[position] is Line.Heading) 0 else 1

        override fun getView(position: Int, old: View?, parent: ViewGroup): View = when (val line = lines[position]) {
            is Line.Heading -> (old as? TextView ?: heading()).apply { text = line.text }
            is Line.Cells -> cells(old as? LinearLayout, line.cells)
        }

        private fun heading(): TextView = look.text("", 13f, look.quiet).apply { setPadding(look.px(8), look.px(6), look.px(8), look.px(4)) }

        private fun cells(old: LinearLayout?, emojis: List<Emoji>): View {
            val row = old?.takeIf { it.childCount == columns } ?: look.row().apply {
                repeat(columns) { addView(tab("").apply { textSize = EMOJI_SIZE }, LayoutParams(0, look.px(CELL), 1f)) }
            }
            for (index in 0 until columns) {
                val emoji = emojis.getOrNull(index)
                (row.getChildAt(index) as TextView).apply {
                    text = emoji?.shown.orEmpty()
                    setOnClickListener(emoji?.let { View.OnClickListener { target.pick(emoji.plain) } })
                    isClickable = emoji != null
                }
            }
            return row
        }
    }

    private companion object {
        /** Older phones have no picture for some emoji; looking at all of them takes longer than a frame. */
        val hasPicture = HashMap<String, Boolean>()
        const val CELL = 46
        const val EMOJI_SIZE = 28f
        const val REPEAT_DELAY = 400L
        const val REPEAT_PAUSE = 90L
        const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
    }
}
