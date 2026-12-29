package app.flicky.keyboard

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Bundle
import android.util.Log
import android.widget.Toast
import java.io.File
import java.io.IOException
import kotlin.concurrent.thread

/** Leaves no file when the phone has no room for all of it. */
internal fun store(photo: Bitmap, file: File) {
    var isWhole = false
    try {
        isWhole = file.outputStream().use { photo.compress(Bitmap.CompressFormat.JPEG, 85, it) }
    } finally {
        if (!isWhole) file.delete()
    }
    if (!isWhole) throw IOException("${file.name} could not be stored")
}

/** Lets the user pick the picture behind the keys, because a keyboard cannot open a picker itself. */
class PhotoActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState != null) return
        try {
            startActivityForResult(Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE), PICK)
        } catch (error: ActivityNotFoundException) {
            fail(error)
        }
    }

    @Deprecated("The replacement needs a library.")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        val picked = data?.data
        if (requestCode != PICK || resultCode != RESULT_OK || picked == null) return finish()
        // The picture may come from the network.
        thread {
            try {
                val file = keep(picked)
                runOnUiThread { use(file) }
            } catch (error: IOException) {
                runOnUiThread { fail(error) }
            } catch (error: SecurityException) {
                runOnUiThread { fail(error) }
            }
        }
    }

    /** A new name each time, because the board reads a path only once. */
    private fun keep(picked: Uri): File {
        val file = File(filesDir, "$PREFIX${System.currentTimeMillis()}")
        store(smaller(picked), file)
        return file
    }

    /** Only one picture stays: the new one, or the old one when the keyboard has ended. */
    private fun use(file: File) {
        val isUsed = KeyboardService.photoChosen(file.path)
        val rest = if (isUsed) filesDir.listFiles { other -> other.name.startsWith(PREFIX) && other != file } else arrayOf(file)
        rest?.forEach(File::delete)
        finish()
    }

    private fun fail(error: Exception) {
        Log.w("Flicky", "the photo is not readable", error)
        Toast.makeText(this, "This picture cannot be read", Toast.LENGTH_LONG).show()
        finish()
    }

    private fun smaller(picked: Uri): Bitmap =
        ImageDecoder.decodeBitmap(ImageDecoder.createSource(contentResolver, picked)) { decoder, info, _ ->
            val scale = minOf(1f, LONGEST_SIDE / maxOf(info.size.width, info.size.height))
            decoder.setTargetSize(maxOf(1, (info.size.width * scale).toInt()), maxOf(1, (info.size.height * scale).toInt()))
        }

    private companion object {
        const val PICK = 1
        const val PREFIX = "background-"
        const val LONGEST_SIDE = 1600f
    }
}
