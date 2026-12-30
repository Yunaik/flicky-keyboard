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
        /** A spot without a name is left out. */
        fun show(name: String) {
            if (contentDescription == name) return
            contentDescription = name
            importantForAccessibility = if (name.isEmpty()) IMPORTANT_FOR_ACCESSIBILITY_NO else IMPORTANT_FOR_ACCESSIBILITY_YES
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

    private var bar = emptyList<Spot>()
    private var keys = emptyList<Spot>()
    private var barPlaces: List<Any>? = null
    private var keyPlaces: List<Any>? = null

    /** The same keys stay the same views, or TalkBack would lose its place. */
    fun show(board: Board, width: Int) {
        val across = width / resources.displayMetrics.density
        val wordsWidth = board.wordsWidth(across)
        val nextKeys = listOf(board.layout, board.boardHeight, board.stripHeight, board.left, board.right, width)
        val nextBar = listOf(board.bar.size, board.stripHeight, wordsWidth)
        if (nextKeys != keyPlaces) {
            keys.forEach(::removeView)
            keys = board.layout.keys.map { key -> Spot { press(key) }.also { add(it, childCount, board.frame(key, across)) } }
        }
        if (nextBar != barPlaces) {
            bar.forEach(::removeView)
            val each = wordsWidth / maxOf(1, board.bar.size)
            bar = board.bar.indices.map { at -> Spot { choose(at) }.also { add(it, at, RectF(at * each, 0f, (at + 1) * each, board.stripHeight)) } }
        }
        barPlaces = nextBar
        keyPlaces = nextKeys
        bar.zip(board.bar) { spot, place -> spot.show(place.label) }
        keys.zip(board.faces) { spot, face -> spot.show(face.name) }
        keys.zip(board.layout.keys) { spot, key -> spot.isSelected = key.kind == "emojiGroup" && key.label == "${board.emoji?.group}" }
    }

    private fun add(spot: Spot, at: Int, frame: RectF) {
        val density = resources.displayMetrics.density
        val place = LayoutParams(Math.round(frame.width() * density), Math.round(frame.height() * density))
        place.leftMargin = Math.round(frame.left * density)
        place.topMargin = Math.round(frame.top * density)
        addView(spot, at, place)
    }
}
