package app.flicky.keyboard

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ProjectTest {
    private val project = Project(InstrumentationRegistry.getInstrumentation().targetContext)

    @Test
    fun feedbackOpensTheFormWithTheVersionAndTheSystem() {
        val page = project.feedback("0.1.0 & more", "Android 15")
        assertEquals(project.repository.toString() + "/issues/new", page.buildUpon().clearQuery().build().toString())
        assertEquals("feedback.yml", page.getQueryParameter("template"))
        assertEquals("Flicky 0.1.0 & more, Android 15", page.getQueryParameter("about"))
    }
}
