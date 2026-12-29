package app.flicky.keyboard

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.SystemClock
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.google.android.gms.tasks.Task
import com.google.android.play.core.review.ReviewInfo
import com.google.android.play.core.review.testing.FakeReviewManager
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test
import org.junit.runner.RunWith
import java.time.LocalDate

@RunWith(AndroidJUnit4::class)
class RatingPromptTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext
    private val store = context.getSharedPreferences("rating test", Context.MODE_PRIVATE)
    private val rating = Rating(store)
    private var shown = 0
    private val reviews = object : FakeReviewManager(context) {
        override fun launchReviewFlow(activity: Activity, info: ReviewInfo): Task<Void> {
            shown++
            return super.launchReviewFlow(activity, info)
        }
    }
    private val activity = instrumentation.startActivitySync(Intent(context, SetupActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    private val prompt = RatingPrompt(activity, rating, reviews, "1.0")

    init {
        val days = (0L..6L).joinToString(",") { """{"day":"${LocalDate.now().minusDays(it)}","words":3}""" }
        store.edit().putString("settings", """{"days":[$days]}""").commit()
    }

    @After
    fun clean() {
        instrumentation.runOnMainSync { prompt.stop(); activity.finish() }
        context.deleteSharedPreferences("rating test")
    }

    /** What the user does, and the milliseconds after it. */
    private fun then(milliseconds: Long, act: () -> Unit) {
        instrumentation.runOnMainSync(act)
        SystemClock.sleep(milliseconds)
    }

    @Test
    fun aRestAfterATryAsksOnce() {
        then(3500) { prompt.start() }
        assertEquals(1, shown)
        assertFalse(rating.isDue(LocalDate.now().plusDays(119), "1.1"))
        then(3500) { prompt.start() }
        assertEquals(1, shown)
    }

    @Test
    fun touchesDelayTheQuestionAndLeavingEndsIt() {
        then(2000) { prompt.start() }
        then(2000) { prompt.touched() }
        assertEquals(0, shown)
        then(3500) { prompt.stop() }
        then(3500) { prompt.touched() }
        assertEquals(0, shown)
    }
}
