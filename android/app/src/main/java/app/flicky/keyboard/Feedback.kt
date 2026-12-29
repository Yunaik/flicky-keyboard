package app.flicky.keyboard

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import java.util.concurrent.Executors

/** The vibration and the sound of the keys, on a thread of their own: the system takes half a millisecond to answer. */
class Feedback(context: Context) {
    private val thread = Executors.newSingleThreadExecutor()
    private val vibrator = context.getSystemService(Vibrator::class.java)
    private val touch = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
    private val pool = SoundPool.Builder().setMaxStreams(SOUNDS_AT_ONCE).setAudioAttributes(touch).build()
    private val sounds = listOf("letter", "delete", "other").associateWith { name -> context.assets.openFd("$name.wav").use { pool.load(it, 1) } }

    fun vibrate(strength: String) = thread.execute {
        val effect = when (strength) {
            "light" -> VibrationEffect.EFFECT_TICK
            "medium" -> VibrationEffect.EFFECT_CLICK
            else -> VibrationEffect.EFFECT_HEAVY_CLICK
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            vibrator.vibrate(VibrationEffect.createPredefined(effect), VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH))
        } else {
            vibrator.vibrate(VibrationEffect.createPredefined(effect), touch)
        }
    }

    fun click(sound: String) = thread.execute {
        pool.play(sounds.getValue(sound), 1f, 1f, 1, 0, 1f)
    }

    fun close() {
        thread.shutdownNow()
        pool.release()
    }

    private companion object {
        /** Fast typing can start a sound before the last one ends. */
        const val SOUNDS_AT_ONCE = 4
    }
}
