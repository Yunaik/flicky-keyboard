package app.flicky.keyboard

import android.content.SharedPreferences
import org.json.JSONObject
import java.time.LocalDate

/** Decides when the app may ask for a rating. The store is the one of the keyboard, whose settings have the days with words. */
class Rating(private val store: SharedPreferences) {
    fun isDue(today: LocalDate, version: String): Boolean =
        daysWithWords(today) >= FEWEST_DAYS && today >= LocalDate.ofEpochDay(store.getLong(ASKED, NEVER)).plusDays(PAUSE) && store.getString(VERSION, null) != version

    /** Google Play does not say whether it showed its window. */
    fun asked(today: LocalDate, version: String) = store.edit().putLong(ASKED, today.toEpochDay()).putString(VERSION, version).apply()

    private fun daysWithWords(today: LocalDate): Int {
        val days = store.getString("settings", null)?.let { JSONObject(it).optJSONArray("days") } ?: return 0
        val recent = today.minusDays(RECENT_DAYS - 1).toString()..today.toString()
        return days.objects().count { it.getString("day") in recent }
    }

    private companion object {
        const val FEWEST_DAYS = 7
        const val RECENT_DAYS = 30L
        const val PAUSE = 120L
        const val NEVER = 0L
        const val ASKED = "ratingAsked"
        const val VERSION = "ratingVersion"
    }
}
