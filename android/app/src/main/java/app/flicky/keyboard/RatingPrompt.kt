package app.flicky.keyboard

import android.app.Activity
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.google.android.play.core.review.ReviewManager
import java.time.LocalDate

/** Shows the rating window of Google Play once the user has tried the keyboard and then rests. */
class RatingPrompt(private val activity: Activity, private val rating: Rating, private val reviews: ReviewManager, private val version: String) {
    private val handler = Handler(Looper.getMainLooper())
    private var isWaiting = false

    /** The user has written something and hidden the keyboard. */
    fun start() {
        stop()
        isWaiting = true
        handler.postDelayed(::ask, this, REST)
    }

    /** Each touch starts the rest anew. */
    fun touched() {
        if (isWaiting) start()
    }

    fun stop() {
        isWaiting = false
        handler.removeCallbacksAndMessages(this)
    }

    private fun ask() {
        isWaiting = false
        if (!rating.isDue(LocalDate.now(), version)) return
        reviews.requestReviewFlow().addOnCompleteListener(activity) { request ->
            if (!request.isSuccessful) {
                Log.w("Flicky", "Google Play gives no rating window", request.exception)
            } else if (activity.hasWindowFocus()) {
                rating.asked(LocalDate.now(), version)
                reviews.launchReviewFlow(activity, request.result)
            }
        }
    }

    private companion object {
        const val REST = 3000L
    }
}
