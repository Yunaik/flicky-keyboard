package app.flicky.keyboard

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Build

/** Tells when a foldable phone stands half folded, as on a table. */
class Hinge(context: Context, private val changed: () -> Unit) : SensorEventListener {
    private val manager = context.getSystemService(SensorManager::class.java)
    private val sensor = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) manager.getDefaultSensor(Sensor.TYPE_HINGE_ANGLE) else null
    var isHalfFolded = false
        private set

    fun watch() {
        if (sensor != null) manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL)
    }

    fun rest() = manager.unregisterListener(this)

    override fun onSensorChanged(event: SensorEvent) {
        val isNow = event.values[0] in HALF
        if (isNow == isHalfFolded) return
        isHalfFolded = isNow
        changed()
    }

    override fun onAccuracyChanged(sensor: Sensor, accuracy: Int) = Unit

    private companion object {
        val HALF = 50f..140f
    }
}
