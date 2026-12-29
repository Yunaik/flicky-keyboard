package app.flicky.keyboard

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.text.TextPaint
import android.text.TextUtils
import android.view.MotionEvent
import android.view.View
import android.widget.FrameLayout

/** What the board does with a touch; places are in dp from the top left of the keys. */
interface TouchTarget {
    fun down(id: Int, x: Double, y: Double, milliseconds: Long)
    fun move(id: Int, x: Double, y: Double)
    fun up(id: Int)
    fun cancel()
    fun tapBar(index: Int)
    fun tapSearch()
}

/** Draws the board and passes every touch to the script. */
@SuppressLint("ViewConstructor")
class BoardView(context: Context, private val target: TouchTarget) : FrameLayout(context) {
    private val pictures = HashMap<String, Picture>()
    private val picture = { name: String -> pictures.getOrPut(name) { context.assets.open("$name.svg").use(::Picture) } }
    private val keys = KeysView(context, picture)
    private val overlay = OverlayView(context, picture)
    private val density = resources.displayMetrics.density
    /** In pixels. */
    val fullHeight get() = Math.round((board?.height ?: 0f) * density)
    /** The fingers whose touches the script follows, by their number in Android. */
    private val fingers = HashMap<Int, Int>()
    private var lastFinger = 0

    /** Most touches change only the overlay. */
    var board: Board? = null
        set(next) {
            val old = field
            field = next
            if (next == null) return
            overlay.show(next)
            if (old == null || !next.hasSameKeys(old)) keys.show(next)
            if (old == null || old.height != next.height) requestLayout()
        }

    init {
        addView(keys)
        addView(overlay)
    }

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        super.onMeasure(widthMeasureSpec, MeasureSpec.makeMeasureSpec(fullHeight, MeasureSpec.EXACTLY))
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(event: MotionEvent): Boolean {
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> down(event, event.actionIndex)
            MotionEvent.ACTION_MOVE -> for (index in 0 until event.pointerCount) {
                fingers[event.getPointerId(index)]?.let { target.move(it, x(event, index), y(event, index)) }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_POINTER_UP -> fingers.remove(event.getPointerId(event.actionIndex))?.let {
                // Android 13 ends the touch of a palm this way while another finger is down.
                if (event.flags and MotionEvent.FLAG_CANCELED != 0) cancel() else target.up(it)
            }
            MotionEvent.ACTION_CANCEL -> cancel()
        }
        return true
    }

    /** The script can only forget all touches at once. */
    private fun cancel() {
        fingers.clear()
        target.cancel()
    }

    private fun x(event: MotionEvent, index: Int): Double = (event.getX(index) / density).toDouble()

    private fun y(event: MotionEvent, index: Int): Double = (event.getY(index) / density - (board?.stripHeight ?: 0f)).toDouble()

    private fun down(event: MotionEvent, index: Int) {
        val board = board ?: return
        val (x, y) = Pair(x(event, index), y(event, index) + board.stripHeight)
        val wordsWidth = board.wordsWidth(width / density)
        if (board.search != null && y < board.search.height) {
            target.tapSearch()
        } else if (y < board.stripHeight && x < wordsWidth) {
            val words = if (board.notice.isEmpty()) board.options.words.size else 0
            if (words > 0) target.tapBar((x / wordsWidth * words).toInt().coerceIn(0, words - 1))
        } else {
            lastFinger++
            fingers[event.getPointerId(index)] = lastFinger
            target.down(lastFinger, x, y - board.stripHeight, event.eventTime)
        }
    }
}

/** A view that draws in dp. */
private abstract class Layer(context: Context) : View(context) {
    private val density = resources.displayMetrics.density
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    // The width of a letter follows its size exactly; otherwise it is rounded, and a word that was made smaller to fit can be too wide.
    private val letters = TextPaint(Paint.ANTI_ALIAS_FLAG or Paint.LINEAR_TEXT_FLAG).apply { textAlign = Paint.Align.CENTER }
    private var board: Board? = null
    protected val across get() = width / density

    protected abstract fun draw(canvas: Canvas, board: Board)

    fun show(next: Board) {
        board = next
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        val board = board ?: return
        canvas.scale(density, density)
        draw(canvas, board)
    }

    protected fun fillRounded(canvas: Canvas, frame: RectF, radius: Float, color: Int) {
        fill.color = color
        canvas.drawRoundRect(frame, radius, radius, fill)
    }

    /** One line in the middle of a frame; a long text ends with dots. */
    protected fun drawText(canvas: Canvas, text: String, size: Float, ink: Int, frame: RectF, isChosen: Boolean) {
        letters.textSize = size
        letters.color = ink
        letters.typeface = if (isChosen) MEDIUM else Typeface.DEFAULT
        val shown = TextUtils.ellipsize(text, letters, frame.width(), TextUtils.TruncateAt.END)
        val line = frame.centerY() - (letters.ascent() + letters.descent()) / 2
        canvas.drawText(shown, 0, shown.length, frame.centerX(), line, letters)
    }

    /** The size of a word in the bar; the name of a correction may need smaller letters to fit. */
    protected fun fittingSize(text: String, width: Float): Float {
        letters.textSize = WORD_SIZE
        letters.typeface = MEDIUM
        val natural = letters.measureText(text)
        return if (natural <= width) WORD_SIZE else maxOf(10f, WORD_SIZE * width / natural)
    }

    /** The label or icon of a key. */
    protected fun drawFace(canvas: Canvas, face: Face, ink: Int, frame: RectF, side: Float, picture: (String) -> Picture) {
        if (face.icon.isEmpty()) return drawText(canvas, face.label, face.size, ink, frame, false)
        val (x, y) = Pair(frame.centerX() - side / 2, frame.centerY() - side / 2)
        picture(face.icon).draw(canvas, RectF(x, y, x + side, y + side), ink)
    }

    protected companion object {
        const val WORD_SIZE = 16f
        const val ICON_SIZE = 22f
        val MEDIUM: Typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
    }
}

/** The background and the keys. */
private class KeysView(context: Context, private val picture: (String) -> Picture) : Layer(context) {
    private val background = Paint()
    private val smooth = Paint(Paint.FILTER_BITMAP_FLAG)
    private var photo: Pair<String, Bitmap?> = Pair("", null)

    override fun draw(canvas: Canvas, board: Board) {
        drawBackground(canvas, board)
        for ((key, face) in board.layout.keys.zip(board.faces)) {
            val frame = board.frame(key, across)
            drawShape(canvas, face, board.palette, frame)
            face.ink?.let { drawFace(canvas, face, it, frame, ICON_SIZE, picture) }
        }
    }

    private fun drawBackground(canvas: Canvas, board: Board) {
        val palette = board.palette
        val (top, bottom) = palette.board
        val whole = RectF(0f, 0f, across, board.height)
        background.shader = LinearGradient(0f, 0f, 0f, board.height, top, bottom, Shader.TileMode.CLAMP)
        canvas.drawRect(whole, background)
        when (palette.backdrop) {
            "" -> Unit
            "photo" -> photoAt(board.photo)?.let { drawPhoto(canvas, it, whole) }
            else -> picture(palette.backdrop).draw(canvas, whole, null)
        }
        canvas.drawColor((palette.shade * 255).toInt() shl 24)
        if (board.layout.rows > 2 && board.bandRow >= 0 && palette.band != null) {
            val row = board.boardHeight / board.layout.rows
            val y = board.stripHeight + row * board.bandRow
            fillRounded(canvas, RectF(0f, y, across, y + row), 0f, palette.band)
        }
    }

    /** Null when the picture is gone; the theme then has only its gradient. */
    private fun photoAt(path: String): Bitmap? {
        if (path != photo.first) photo = Pair(path, BitmapFactory.decodeFile(path))
        return photo.second
    }

    private fun drawPhoto(canvas: Canvas, photo: Bitmap, frame: RectF) {
        val scale = maxOf(frame.width() / photo.width, frame.height() / photo.height)
        val (width, height) = Pair(photo.width * scale, photo.height * scale)
        val (x, y) = Pair(frame.centerX() - width / 2, frame.centerY() - height / 2)
        canvas.drawBitmap(photo, null, RectF(x, y, x + width, y + height), smooth)
    }

    /** The edge is a larger shape behind the key; depth makes it thicker at the bottom. */
    private fun drawShape(canvas: Canvas, face: Face, palette: Palette, frame: RectF) {
        val color = face.color ?: return
        if (palette.edge == null) return fillRounded(canvas, frame, palette.radius, color)
        fillRounded(canvas, frame, palette.radius, palette.edge)
        val inner = RectF(frame.left + 1, frame.top + 1, frame.right - 1, frame.bottom - maxOf(1f, palette.depth))
        fillRounded(canvas, inner, palette.radius, color)
    }
}

/** The strip above the keys, the touched key and the letter above the finger. */
private class OverlayView(context: Context, private val picture: (String) -> Picture) : Layer(context) {
    private val shadow = Paint(Paint.ANTI_ALIAS_FLAG)

    override fun draw(canvas: Canvas, board: Board) {
        val palette = board.palette
        drawStrip(canvas, board, palette.ink, palette.quiet)
        board.action?.let { drawAction(canvas, it, board) }
        if (board.pressed >= 0 && palette.pressed != null) {
            val frame = board.frame(board.layout.keys[board.pressed], across)
            fillRounded(canvas, frame, palette.radius, palette.pressed)
            drawFace(canvas, board.faces[board.pressed], palette.ink, frame, ICON_SIZE, picture)
        }
        board.popUp?.let { drawPopUp(canvas, it, board.stripHeight, palette) }
    }

    private fun drawPopUp(canvas: Canvas, popUp: PopUp, stripHeight: Float, palette: Palette) {
        val color = palette.pressed ?: return
        val top = popUp.top + stripHeight
        val frame = RectF(popUp.left, top, popUp.left + popUp.width, top + popUp.height)
        shadow.color = color
        shadow.setShadowLayer(8f, 0f, 2f, 0x40000000)
        canvas.drawRoundRect(frame, 10f, 10f, shadow)
        drawText(canvas, popUp.label, 28f, palette.ink, frame, false)
    }

    private fun drawAction(canvas: Canvas, action: ActionButton, board: Board) {
        val pressed = board.palette.pressed?.takeIf { action.isPressed }
        val frame = RectF(across - action.width + 4, 2f, across - 4, board.stripHeight - 2)
        (pressed ?: action.face.color)?.let { fillRounded(canvas, frame, frame.height() / 2, it) }
        val ink = if (pressed != null) board.palette.ink else action.face.ink
        ink?.let { drawFace(canvas, action.face, it, frame, ACTION_ICON_SIZE, picture) }
    }

    private fun drawField(canvas: Canvas, search: Search, hint: String, ink: Int, quiet: Int) {
        val frame = RectF(10f, 4f, across - 10, search.height - 4)
        fillRounded(canvas, frame, 10f, (quiet and 0xFFFFFF) or (FIELD_ALPHA shl 24))
        val hasText = search.text.isNotEmpty()
        val middle = RectF(frame.left + SIDE, frame.top, frame.right - SIDE, frame.bottom)
        drawText(canvas, if (hasText) "${search.text}|" else hint, WORD_SIZE, if (hasText) ink else quiet, middle, false)
        drawText(canvas, "✕", 15f, quiet, RectF(frame.right - SIDE, frame.top, frame.right, frame.bottom), false)
    }

    private fun drawStrip(canvas: Canvas, board: Board, ink: Int, quiet: Int) {
        board.search?.let { drawField(canvas, it, board.labels.search, ink, quiet) }
        val strip = RectF(0f, board.search?.height ?: 0f, board.wordsWidth(across), board.stripHeight)
        if (board.notice.isNotEmpty()) return drawText(canvas, board.notice, 14f, quiet, strip, false)
        val width = strip.width() / maxOf(1, board.options.words.size)
        board.options.words.forEachIndexed { index, word ->
            val isChosen = index == board.options.index
            val size = if (board.search == null) fittingSize(word, width) else EMOJI_SIZE
            drawText(canvas, word, size, if (isChosen) ink else quiet, RectF(index * width, strip.top, (index + 1) * width, strip.bottom), isChosen)
        }
    }

    private companion object {
        const val ACTION_ICON_SIZE = 20f
        const val EMOJI_SIZE = 30f
        const val FIELD_ALPHA = 41
        /** The free space at the ends of the search field; the right one has the cross. */
        const val SIDE = 34f
    }
}
