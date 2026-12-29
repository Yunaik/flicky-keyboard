package app.flicky.keyboard

import android.content.Context
import android.net.Uri
import org.json.JSONObject

/** Where users report problems and star the project, from the English part of the guide.json that all apps share. */
class Project(context: Context) {
    class Line(line: JSONObject) {
        val title: String = line.getString("title")
        val body: String = line.getString("body")
    }

    private val guide = JSONObject(context.assets.open("guide.json").bufferedReader().use { it.readText() }).getJSONObject("en")
    private val texts = guide.getJSONObject("texts").getJSONObject("feedback")
    val title: String = texts.getString("title")
    val send = Line(texts.getJSONObject("send"))
    val star = Line(texts.getJSONObject("star"))
    val repository: Uri = Uri.parse(guide.getString("repository"))

    /** A new issue with the form of .github/ISSUE_TEMPLATE/feedback.yml; the user sees the version and the system before sending. */
    fun feedback(version: String, system: String): Uri = repository.buildUpon().appendPath("issues").appendPath("new")
        .appendQueryParameter("template", "feedback.yml").appendQueryParameter("about", "Flicky $version, $system").build()
}
