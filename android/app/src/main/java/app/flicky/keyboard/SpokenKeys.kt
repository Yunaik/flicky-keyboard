package app.flicky.keyboard

import android.annotation.SuppressLint
import android.content.Context
import android.os.Bundle
import android.view.View
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Button
import android.widget.FrameLayout

/** Names the keys beside the emoji for TalkBack; touches fall through to the board. */
@SuppressLint("ViewConstructor")
class SpokenKeys(context: Context, private val press: (Key) -> Unit) : FrameLayout(context) {
    private inner class Spot(private val key: Key, name: String) : View(context) {
        init {
            contentDescription = name
            importantForAccessibility = IMPORTANT_FOR_ACCESSIBILITY_YES
        }

        override fun onInitializeAccessibilityNodeInfo(info: AccessibilityNodeInfo) {
            super.onInitializeAccessibilityNodeInfo(info)
            info.className = Button::class.java.name
            info.addAction(AccessibilityNodeInfo.AccessibilityAction.ACTION_CLICK)
        }

        override fun performAccessibilityAction(action: Int, arguments: Bundle?): Boolean {
            if (action != AccessibilityNodeInfo.ACTION_CLICK) return super.performAccessibilityAction(action, arguments)
            press(key)
            return true
        }
    }

    private var shown: List<Any>? = null

    /** The same keys stay the same views, or TalkBack would lose its place. */
    fun show(board: Board, width: Int) {
        val places = listOf(board.layout, board.boardHeight, board.left, board.right, width)
        if (places != shown) place(board, width)
        shown = places
        board.layout.keys.forEachIndexed { at, key -> getChildAt(at).isSelected = key.kind == "emojiGroup" && key.label == "${board.emoji?.group}" }
    }

    private fun place(board: Board, width: Int) {
        val density = resources.displayMetrics.density
        removeAllViews()
        board.layout.keys.zip(board.faces) { key, face ->
            val frame = board.frame(key, width / density)
            val place = LayoutParams(Math.round(frame.width() * density), Math.round(frame.height() * density))
            place.leftMargin = Math.round(frame.left * density)
            place.topMargin = Math.round(frame.top * density)
            addView(Spot(key, face.label), place)
        }
    }
}
