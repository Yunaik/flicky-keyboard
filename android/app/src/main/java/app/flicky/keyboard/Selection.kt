package app.flicky.keyboard

/** Where the selection of the field is. The app reports it late, so between reports it is where the keyboard put it. */
class Selection {
    var range = UNKNOWN
        private set
    /** Where the keyboard put the cursor since the last report, oldest first. */
    private var unreported = emptyList<Int>()
    val isKnown get() = range.first >= 0
    val isEmpty get() = range.first == range.last

    /** The order of the ends says where the user began, which does not matter here. */
    fun set(start: Int, end: Int) {
        unreported = emptyList()
        range = minOf(start, end)..maxOf(start, end)
    }

    fun forget() = set(-1, -1)

    fun put(cursor: Int) {
        range = cursor..cursor
        unreported = (unreported + cursor).takeLast(MOST_PLACES)
    }

    /** Reports come in order, so the report of an earlier place says nothing about the last one. */
    fun report(start: Int, end: Int) {
        val index = if (start == end) unreported.indexOf(start) else -1
        if (index in 0 until unreported.lastIndex) unreported = unreported.drop(index + 1) else set(start, end)
    }

    /** After a pause no late report is on its way; an app does not report edits that cancel each other. */
    fun settle() {
        unreported = emptyList()
    }

    private companion object {
        val UNKNOWN = -1..-1
        /** Fast typing in an app that reports nothing must not fill the memory. */
        const val MOST_PLACES = 32
    }
}
