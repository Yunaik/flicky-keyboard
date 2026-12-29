package app.flicky.keyboard

import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.view.Gravity
import android.view.View
import android.view.Window
import android.view.WindowInsetsController
import android.widget.LinearLayout
import android.widget.TextView

/** Colours and simple views for the pages, the emoji and the app, in light or dark. */
class Look(private val context: Context) {
    private val isDark = isDark(context.resources.configuration)
    private val density = context.resources.displayMetrics.density
    val ground = if (isDark) 0xFF121316.toInt() else 0xFFF1F2F5.toInt()
    val card = if (isDark) 0xFF1F2126.toInt() else 0xFFFFFFFF.toInt()
    val ink = if (isDark) 0xFFF2F4F7.toInt() else 0xFF15181E.toInt()
    val quiet = if (isDark) 0xFFA3ABB9.toInt() else 0xFF565E6C.toInt()
    val fill = if (isDark) 0xFF33363C.toInt() else 0xFFE2E5EA.toInt()
    val accent = if (isDark) 0xFF7FD3C8.toInt() else 0xFF0F6E68.toInt()
    val onAccent = if (isDark) 0xFF06201E.toInt() else 0xFFFFFFFF.toInt()
    val danger = if (isDark) 0xFFFF8A7A.toInt() else 0xFFB3261E.toInt()

    fun px(dp: Number): Int = Math.round(dp.toFloat() * density)

    fun text(text: String, size: Float, color: Int): TextView = TextView(context).apply {
        this.text = text
        textSize = size
        setTextColor(color)
    }

    fun rounded(color: Int, radius: Number): GradientDrawable = GradientDrawable().apply {
        setColor(color)
        cornerRadius = px(radius).toFloat()
    }

    fun button(text: String, isStrong: Boolean, tapped: () -> Unit): TextView = text(text, 15f, if (isStrong) onAccent else ink).apply {
        background = rounded(if (isStrong) accent else fill, 18)
        gravity = Gravity.CENTER
        setPadding(px(14), px(8), px(14), px(8))
        setOnClickListener { tapped() }
    }

    fun row(vararg views: View): LinearLayout = LinearLayout(context).apply {
        gravity = Gravity.CENTER_VERTICAL
        views.forEach(::addView)
    }

    fun column(): LinearLayout = LinearLayout(context).apply { orientation = LinearLayout.VERTICAL }

    companion object {
        fun isDark(configuration: Configuration): Boolean =
            configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES

        /** Gives the system's bars icons that are visible on this colour. */
        fun fitBars(window: Window, ground: Int) {
            val isLight = Color.luminance(ground) > 0.5f
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val both = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS or WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                window.insetsController?.setSystemBarsAppearance(if (isLight) both else 0, both)
            } else {
                val both = View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR or View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                val old = window.decorView.systemUiVisibility
                window.decorView.systemUiVisibility = if (isLight) old or both else old and both.inv()
            }
        }
    }
}

/** Takes the free space of a row. */
fun <Kind : View> Kind.wide(): Kind = apply { layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f) }
