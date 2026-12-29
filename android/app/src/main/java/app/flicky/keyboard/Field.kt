package app.flicky.keyboard

import android.text.InputType
import android.view.inputmethod.EditorInfo

/** What kind of text a field wants. Only ordinary text is corrected and learned from. */
data class Field(val kind: Kind, val capitalizes: Boolean) {
    enum class Kind(val layer: String) { TEXT("letters"), PLAIN("letters"), NUMBER("symbols") }

    constructor(info: EditorInfo) : this(kindOf(info), info.inputType and CAPITALS != 0)

    private companion object {
        const val CAPITALS = InputType.TYPE_TEXT_FLAG_CAP_SENTENCES or InputType.TYPE_TEXT_FLAG_CAP_WORDS or InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS

        /** Every other variation may be a password or an address. */
        val TEXTS = setOf(
            InputType.TYPE_TEXT_VARIATION_NORMAL, InputType.TYPE_TEXT_VARIATION_EMAIL_SUBJECT, InputType.TYPE_TEXT_VARIATION_SHORT_MESSAGE,
            InputType.TYPE_TEXT_VARIATION_LONG_MESSAGE, InputType.TYPE_TEXT_VARIATION_PERSON_NAME, InputType.TYPE_TEXT_VARIATION_WEB_EDIT_TEXT,
        )

        fun kindOf(info: EditorInfo): Kind = when (info.inputType and InputType.TYPE_MASK_CLASS) {
            InputType.TYPE_CLASS_NUMBER, InputType.TYPE_CLASS_PHONE, InputType.TYPE_CLASS_DATETIME -> Kind.NUMBER
            InputType.TYPE_CLASS_TEXT -> if (isOrdinary(info)) Kind.TEXT else Kind.PLAIN
            else -> Kind.PLAIN
        }

        fun isOrdinary(info: EditorInfo): Boolean {
            val asksForNothing = info.inputType and InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS != 0
            val isIncognito = info.imeOptions and EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING != 0
            return info.inputType and InputType.TYPE_MASK_VARIATION in TEXTS && !asksForNothing && !isIncognito
        }
    }
}
