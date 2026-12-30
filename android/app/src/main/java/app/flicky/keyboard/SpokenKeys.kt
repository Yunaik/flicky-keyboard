package app.flicky.keyboard

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.RectF
import android.os.Bundle
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Button
import android.widget.FrameLayout

/** Names the keys and the places of the strip for TalkBack; touches fall through to the board. */
@SuppressLint("ViewConstructor")
class SpokenKeys(context: Context, private val press: (Key) -> Unit, private val choose: (Int) -> Unit) : FrameLayout(context) {
    private inner class Spot(private val tap: () -> Unit) : View(context) {
        init {
            importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
        }

        override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
            super.onInitializeAccessibilityNodeInfo(info)
            info.className = Button::class.java.name
            info.addAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_CLICK)
        }

        override fun performAccessibilityAction(action: Int, arguments: Bundle?): Boolean {
            if (action != AccessibilityNodeInfo.ACTION_CLICK) return super.performAccessibilityAction(action, arguments)
            tap()
            return true
        }
    }

    private var shown: List<Any>? = null

    /** The same keys stay the same views, or TalkBack would lose its place. */
    fun show(board: Board, width: Int) {
        val places = listOf(board.layout, board.boardHeight, board.left, board.right, board.bar.size, width)
        if (places != shown) place(board, width)
        shown = places
        val names = board.bar.map(Place::label) + board.faces.map(Face::label)
        names.forEachIndexed { at, name -> getChildAt(at).run { if (contentDescription != name) contentDescription = name } }
        board.layout.keys.forEachIndexed { at, key -> getChildAt(board.bar.size + at).isSelected = key.kind == "emojiGroup" && key.label == "${board.emoji?.group}" }
    }

    private fun place(board: Board, width: Int) {
        val across = width / resources.displayMetrics.density
        removeAllViews()
        val each = board.wordsWidth(across) / maxOf(1, board.bar.size)
        repeat(board.bar.size) { at -> add(Spot { choose(at) }, RectF(at * each, 0f, (at + 1) * each, board.stripHeight)) }
        board.layout.keys.forEach { key -> add(Spot { press(key) }, board.frame(key, across)) }
    }

    private fun add(spot: Spot, frame: RectF) {
        val density = resources.displayMetrics.density
        val place = LayoutParams(Math.round(frame.width() * density), Math.round(frame.height() * density))
        place.leftMargin = Math.round(frame.left * density)
        place.topMargin = Math.round(frame.top * density)
        addView(spot, place)
    }
}
