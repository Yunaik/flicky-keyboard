package app.flicky.keyboard

import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.database.ContentObserver
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.View
import android.view.WindowInsets
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Toast
import com.google.android.play.core.review.ReviewManagerFactory

/** Helps to turn the keyboard on, and explains the gestures. */
class SetupActivity : Activity() {
    private val keyboards by lazy { getSystemService(InputMethodManager::class.java) }
    private lateinit var look: Look
    private lateinit var steps: LinearLayout
    private lateinit var sample: EditText
    private val version by lazy { checkNotNull(packageManager.getPackageInfo(packageName, 0).versionName) }
    private val isFromPlay by lazy { installer() == "com.android.vending" }
    private val prompt by lazy { RatingPrompt(this, Rating(getSharedPreferences("flicky", MODE_PRIVATE)), ReviewManagerFactory.create(this), version) }
    private var hasKeyboard = false
    private val choices = object : ContentObserver(Handler(Looper.getMainLooper())) {
        override fun onChange(isSelf: Boolean) = showSteps()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        look = Look(this)
        steps = look.column()
        val content = look.column().apply { setPadding(look.px(16), look.px(16), look.px(16), look.px(24)) }
        content.addView(look.text("Flicky", 28f, look.ink).apply { typeface = Typeface.DEFAULT_BOLD })
        content.addView(steps)
        sample = field()
        content.addView(card(heading("Try it"), sample))
        content.addView(card(heading("Gestures"), *GESTURES.map { (sign, text) -> gesture(sign, text) }.toTypedArray()))
        content.addView(feedback())
        content.addView(card(heading("Licences"), paragraph("Flicky is free software under the Apache License 2.0."), quietButton("Show the licences", ::showLicences)))
        content.addView(card(paragraph("Word pairs are counted from sentences of tatoeba.org, licensed under CC BY 2.0 FR.")))
        setContentView(ScrollView(this).apply {
            fitsSystemWindows = true
            setBackgroundColor(look.ground)
            addView(content)
            if (isFromPlay) setOnApplyWindowInsetsListener { view, insets ->
                watchKeyboard(insets)
                view.onApplyWindowInsets(insets)
            }
        })
        Look.fitBars(window, look.ground)
    }

    /** The user chooses keyboards in windows of the system, while this one may stay visible. */
    override fun onStart() {
        super.onStart()
        for (name in listOf(Settings.Secure.DEFAULT_INPUT_METHOD, Settings.Secure.ENABLED_INPUT_METHODS)) {
            contentResolver.registerContentObserver(Settings.Secure.getUriFor(name), false, choices)
        }
        showSteps()
    }

    override fun onStop() {
        super.onStop()
        contentResolver.unregisterContentObserver(choices)
    }

    /** Android 10 does not tell apps about the keyboard, so nobody is asked there. */
    private fun watchKeyboard(insets: WindowInsets) {
        val isShown = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && insets.isVisible(WindowInsets.Type.ime())
        if (isShown) prompt.stop() else if (hasKeyboard && sample.text.isNotBlank()) prompt.start()
        hasKeyboard = isShown
    }

    override fun onUserInteraction() {
        super.onUserInteraction()
        if (isFromPlay) prompt.touched()
    }

    /** Also when a dialog opens. */
    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (!hasFocus && isFromPlay) prompt.stop()
    }

    private fun installer(): String? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) packageManager.getInstallSourceInfo(packageName).installingPackageName
        else @Suppress("DEPRECATION") packageManager.getInstallerPackageName(packageName)

    private fun showSteps() {
        val isOn = keyboards.enabledInputMethodList.any { it.packageName == packageName }
        val isChosen = Settings.Secure.getString(contentResolver, Settings.Secure.DEFAULT_INPUT_METHOD).orEmpty().startsWith("$packageName/")
        steps.removeAllViews()
        steps.addView(
            when {
                !isOn -> card(
                    heading("Turn on Flicky"), paragraph("Find Flicky in the list of keyboards and turn it on. Flicky sends nothing that you type."),
                    button("Open the list of keyboards") { startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS)) },
                )
                !isChosen -> card(
                    heading("Choose Flicky"), paragraph("Flicky is on. Choose it as your keyboard."),
                    button("Choose the keyboard") { keyboards.showInputMethodPicker() },
                )
                else -> card(heading("Flicky is your keyboard"), paragraph("Hold 123 on the keyboard for its settings."))
            },
        )
    }

    private fun feedback(): View {
        val project = Project(this)
        val rows = listOfNotNull(
            leave(project.send.title, project.send.body, project.feedback(version, "Android ${Build.VERSION.RELEASE}")),
            leave(project.star.title, project.star.body, project.repository),
            if (isFromPlay) leave("Rate Flicky", "Opens Google Play", Uri.parse("https://play.google.com/store/apps/details?id=$packageName")) else null,
        )
        return card(heading(project.title), *rows.toTypedArray())
    }

    /** A row that opens a page in the browser or in Google Play. */
    private fun leave(title: String, body: String, page: Uri): View {
        val texts = look.column().apply {
            addView(look.text(title, 16f, look.ink))
            addView(look.text(body, 14f, look.quiet))
        }
        return look.row(texts.wide(), look.text("↗", 18f, look.quiet).apply { importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO }).apply {
            minimumHeight = look.px(56)
            setOnClickListener { open(page) }
        }
    }

    private fun open(page: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, page))
        } catch (error: ActivityNotFoundException) {
            Log.w("Flicky", "no app opens $page", error)
            Toast.makeText(this, "This phone has no browser", Toast.LENGTH_LONG).show()
        }
    }

    private fun card(vararg views: View): View = look.column().apply {
        background = look.rounded(look.card, 16)
        setPadding(look.px(16), look.px(14), look.px(16), look.px(14))
        views.forEach(::addView)
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
            .apply { topMargin = look.px(12) }
    }

    private fun heading(text: String): View = look.text(text, 18f, look.ink).apply { typeface = Typeface.DEFAULT_BOLD }

    private fun paragraph(text: String): View = look.text(text, 15f, look.quiet).apply { setPadding(0, look.px(6), 0, look.px(6)) }

    private fun gesture(sign: String, text: String): View {
        val picture = look.text(sign, 17f, look.accent).apply {
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            background = look.rounded(look.fill, 10)
            importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        }
        return look.row().apply {
            gravity = Gravity.TOP
            setPadding(0, look.px(8), 0, look.px(8))
            addView(picture, LinearLayout.LayoutParams(look.px(44), look.px(40)).apply { marginEnd = look.px(14) })
            addView(look.text(text, 15f, look.quiet).wide())
        }
    }

    private fun button(text: String, tapped: () -> Unit): View = look.button(text, true, tapped).apply { minHeight = look.px(48) }

    private fun quietButton(text: String, tapped: () -> Unit): View = look.button(text, false, tapped).apply { minHeight = look.px(48) }

    private fun showLicences() {
        val text = assets.open("licences.txt").bufferedReader().use { it.readText() }
        AlertDialog.Builder(this).setTitle("Licences").setMessage(text).setPositiveButton(android.R.string.ok, null).show()
    }

    private fun field(): EditText = EditText(this).apply {
        id = R.id.sample
        hint = "Try it here"
        minLines = 3
        gravity = Gravity.TOP
        setTextColor(look.ink)
        setHintTextColor(look.quiet)
        inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE
    }

    private companion object {
        val GESTURES = listOf(
            "→" to "Correct the word and add a space. Again: a full stop. The space bar does the same.",
            "←" to "Delete a word. Stay down for more words, go back to bring them back.",
            "↑" to "The suggestion before, also your own word. Swipe up again on your own word, or tap it in the bar, to add it to your dictionary. Tap it once more to forget it.",
            "↓" to "The next suggestion. Some letters do more: A selects all, X cuts, C copies, V pastes.",
            "⟷" to "Hold a letter and slide: move the cursor. In German, hold A, O, U or S for ä, ö, ü or ß.",
            "⌫" to "Swipe up for Enter, left for emoji, down to hide. Hold it to see your shortcuts.",
            "⇧" to "Swipe right for symbols, again for more, up for the next language, down for the next keyboard.",
            "123" to "Hold it for settings and statistics. Swipe up for pasted texts.",
            "⇊" to "Two fingers down: only letters, without 123 and the space bar. For the settings swipe right on shift and hold ABC.",
        )
    }
}
