package app.flicky.keyboard

import android.content.res.AssetManager
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileNotFoundException
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.channels.FileChannel
import java.security.MessageDigest

/** A file with words to fetch; `Download` in downloads.ts describes it. */
class Download(val name: String, val stored: String, val address: String, val bytes: Int, val sha256: String) {
    constructor(json: JSONObject) : this(
        json.getString("name"), json.getString("stored"), json.getString("address"), json.getInt("bytes"), json.getString("sha256"),
    )
}

/** Why words did not come, by the name of its notice in texts.ts. */
enum class Refusal(val notice: String) {
    OFFLINE("wordsOffline"), NOT_FOUND("wordsNotFound"), MISSING("wordsMissing"), DAMAGED("wordsDamaged")
}

class RefusedWords(val refusal: Refusal, message: String) : IOException(message)

/** The files with words, inside the app or fetched later. */
class WordStore(private val assets: AssetManager, private val folder: File) {
    private val inside = assets.list("").orEmpty().toSet()

    fun has(name: String): Boolean = name in inside || File(folder, name).isFile

    /** Maps a file into memory, so that nothing is copied. */
    fun read(name: String): ByteBuffer = when {
        name in inside -> assets.openFd(name).use { file ->
            FileInputStream(file.fileDescriptor).use { it.channel.map(FileChannel.MapMode.READ_ONLY, file.startOffset, file.length) }
        }
        has(name) -> FileInputStream(File(folder, name)).use { it.channel.map(FileChannel.MapMode.READ_ONLY, 0, it.channel.size()) }
        else -> throw FileNotFoundException(name)
    }

    /** Waits for the network, so it must not run on the main thread. */
    fun fetch(downloads: List<Download>) {
        for (download in downloads) keep(contentOf(download), download)
    }

    /** Stores a file only when it is the one that this version of the app expects. */
    fun keep(content: ByteArray, download: Download) {
        val sum = MessageDigest.getInstance("SHA-256").digest(content).joinToString("") { "%02x".format(it) }
        if (content.size != download.bytes || sum != download.sha256) throw RefusedWords(Refusal.DAMAGED, "${download.name} has ${content.size} bytes and the sum $sum")
        folder.mkdirs()
        // A file has its final name only when it is complete.
        val part = File(folder, "${download.stored}.part")
        part.writeBytes(content)
        if (!part.renameTo(File(folder, download.stored))) throw IOException("${download.stored} could not be stored")
        val isOld = { file: File -> file.name.endsWith("-${download.name}") && file.name != download.stored }
        folder.listFiles(isOld)?.forEach(File::delete)
    }

    private fun contentOf(download: Download): ByteArray {
        if (!download.address.startsWith("https://")) throw RefusedWords(Refusal.MISSING, "${download.address} is not usable")
        val connection = URL(download.address).openConnection() as HttpURLConnection
        connection.connectTimeout = TIMEOUT
        connection.readTimeout = TIMEOUT
        try {
            when (val answer = connection.responseCode) {
                HttpURLConnection.HTTP_OK -> Unit
                HttpURLConnection.HTTP_NOT_FOUND -> throw RefusedWords(Refusal.NOT_FOUND, "${download.address} does not exist")
                else -> throw RefusedWords(Refusal.MISSING, "the server answered $answer")
            }
            // One byte more than expected is enough to see that the file is wrong.
            return connection.inputStream.use { it.readNBytesUpTo(download.bytes + 1) }
        } catch (error: RefusedWords) {
            throw error
        } catch (error: IOException) {
            throw RefusedWords(Refusal.OFFLINE, "${download.address} could not be read").apply { initCause(error) }
        } finally {
            connection.disconnect()
        }
    }

    private companion object {
        const val TIMEOUT = 15_000
    }
}

private fun java.io.InputStream.readNBytesUpTo(most: Int): ByteArray {
    val buffer = ByteArray(most)
    var length = 0
    while (length < most) {
        val read = read(buffer, length, most - length)
        if (read < 0) break
        length += read
    }
    return buffer.copyOf(length)
}
