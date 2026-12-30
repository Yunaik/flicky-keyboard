package app.flicky.keyboard

import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.util.Xml
import org.xmlpull.v1.XmlPullParser
import java.io.InputStream

/** The shapes of one of the app's SVG files, which use rect, circle and path with absolute M, L, H, V, Q, T, C and Z. */
class Picture(file: InputStream) {
    private class Shape(val path: Path, val hollow: Path, val color: Int, val opacity: Float)

    private var width = 0f
    private var height = 0f
    private val shapes = mutableListOf<Shape>()
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)

    init {
        val parser = Xml.newPullParser()
        parser.setInput(file, null)
        while (parser.next() != XmlPullParser.END_DOCUMENT) if (parser.eventType == XmlPullParser.START_TAG) read(parser)
        check(width > 0) { "the picture has no size" }
    }

    private fun read(tag: XmlPullParser) {
        val number = { name: String -> tag.getAttributeValue(null, name)?.toFloat() ?: 0f }
        val path = Path()
        when (tag.name) {
            "svg" -> {
                width = number("width")
                height = number("height")
                return
            }
            "rect" -> path.addRect(number("x"), number("y"), number("x") + number("width"), number("y") + number("height"), Path.Direction.CW)
            "circle" -> path.addCircle(number("cx"), number("cy"), number("r"), Path.Direction.CW)
            "path" -> Outline(tag.getAttributeValue(null, "d")).drawOn(path)
            else -> error("${tag.name} is not supported")
        }
        // The icons cut holes with a second outline.
        val hollow = Path(path).apply { fillType = Path.FillType.EVEN_ODD }
        shapes += Shape(path, hollow, checkNotNull(colourOf(tag.getAttributeValue(null, "fill") ?: "#000000")), tag.getAttributeValue(null, "fill-opacity")?.toFloat() ?: 1f)
    }

    /** Fills a rectangle; ink replaces the colours of the file. */
    fun draw(canvas: Canvas, frame: RectF, ink: Int?) {
        val scale = maxOf(frame.width() / width, frame.height() / height)
        val saved = canvas.save()
        canvas.clipRect(frame)
        canvas.translate(frame.centerX() - width * scale / 2, frame.bottom - height * scale)
        canvas.scale(scale, scale)
        for (shape in shapes) {
            paint.color = ink ?: shape.color
            paint.alpha = Math.round(paint.alpha * shape.opacity)
            canvas.drawPath(if (ink == null) shape.path else shape.hollow, paint)
        }
        canvas.restoreToCount(saved)
    }
}

/** The commands of an SVG path. */
private class Outline(text: String) {
    private val parts = PART.findAll(text).map { it.value }.toList()
    private var at = 0
    private var x = 0f
    private var y = 0f
    private var controlX = 0f
    private var controlY = 0f

    fun drawOn(path: Path) {
        var command = ""
        while (at < parts.size) {
            // A command stays in force for the numbers after its own.
            if (parts[at][0].isLetter()) command = parts[at++]
            draw(command, path)
        }
    }

    private fun number(): Float = parts[at++].toFloat()

    private fun moveTo(nextX: Float, nextY: Float) {
        x = nextX
        y = nextY
    }

    private fun draw(command: String, path: Path) {
        when (command) {
            "M" -> moveTo(number(), number()).also { path.moveTo(x, y) }
            "L" -> moveTo(number(), number()).also { path.lineTo(x, y) }
            "H" -> moveTo(number(), y).also { path.lineTo(x, y) }
            "V" -> moveTo(x, number()).also { path.lineTo(x, y) }
            "Q" -> curve(number(), number(), path)
            "T" -> curve(2 * x - controlX, 2 * y - controlY, path)
            "C" -> {
                val controls = List(4) { number() }
                moveTo(number(), number())
                path.cubicTo(controls[0], controls[1], controls[2], controls[3], x, y)
            }
            "Z" -> path.close()
            else -> error("$command is not supported")
        }
    }

    private fun curve(nextControlX: Float, nextControlY: Float, path: Path) {
        controlX = nextControlX
        controlY = nextControlY
        moveTo(number(), number())
        path.quadTo(controlX, controlY, x, y)
    }

    private companion object {
        val PART = Regex("[A-Z]|-?[0-9.]+")
    }
}
