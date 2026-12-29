package app.flicky.keyboard

import android.content.Context
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.time.LocalDate

@RunWith(AndroidJUnit4::class)
class RatingTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val store = context.getSharedPreferences("rating test", Context.MODE_PRIVATE)
    private val rating = Rating(store)

    @After
    fun clean() {
        context.deleteSharedPreferences("rating test")
    }

    private fun type(vararg daysAgo: Long) {
        val days = daysAgo.joinToString(",") { """{"day":"${TODAY.minusDays(it)}","words":3}""" }
        store.edit().putString("settings", """{"days":[$days]}""").commit()
    }

    @Test
    fun aFreshInstallIsNotAsked() {
        assertFalse(rating.isDue(TODAY, "1.0"))
        store.edit().putString("settings", "{}").commit()
        assertFalse(rating.isDue(TODAY, "1.0"))
    }

    @Test
    fun wordsOnSevenOfTheLastThirtyDaysAreNeeded() {
        type(0, 1, 2, 3, 4, 5)
        assertFalse(rating.isDue(TODAY, "1.0"))
        type(0, 1, 2, 3, 4, 5, 30)
        assertFalse(rating.isDue(TODAY, "1.0"))
        type(0, 1, 2, 3, 4, 5, -1)
        assertFalse(rating.isDue(TODAY, "1.0"))
        type(0, 1, 2, 3, 4, 5, 29)
        assertTrue(rating.isDue(TODAY, "1.0"))
    }

    @Test
    fun theNextRequestNeedsANewVersionAndAPause() {
        type(0, 1, 2, 3, 4, 5, 6)
        rating.asked(TODAY.minusDays(119), "1.0")
        assertFalse(rating.isDue(TODAY, "1.1"))
        rating.asked(TODAY.minusDays(120), "1.0")
        assertFalse(rating.isDue(TODAY, "1.0"))
        assertTrue(Rating(store).isDue(TODAY, "1.1"))
    }

    private companion object {
        val TODAY: LocalDate = LocalDate.of(2026, 12, 29)
    }
}
