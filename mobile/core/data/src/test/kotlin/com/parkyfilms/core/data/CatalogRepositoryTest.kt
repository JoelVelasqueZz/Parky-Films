package com.parkyfilms.core.data

import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.parkyfilms.core.data.catalog.CatalogRepository
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.toFailure
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.dataStoreIn
import com.parkyfilms.core.data.storage.ParkyDatabase
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import mockwebserver3.Dispatcher
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.RecordedRequest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class CatalogRepositoryTest {
    private val server = MockWebServer()
    private val database = ParkyDatabase.inMemory(ApplicationProvider.getApplicationContext())
    private val answers = mutableMapOf(
        "/api/movies/" to "movies", "/api/functions/" to "functions", "/api/coming-soon/" to "soon", "/api/functions/catalog" to "catalog",
    )

    @Before fun start() {
        server.dispatcher = object : Dispatcher() {
            override fun dispatch(request: RecordedRequest): MockResponse =
                answers[request.url.encodedPath]?.let { json(fixture(it)) } ?: json("""{"code":"INTERNAL_ERROR","error":"x"}""", 500)
        }
        server.start()
    }

    @After fun stop() { server.close(); database.close() }

    private fun repository() = CatalogRepository(
        server.api(SessionStore(dataStoreIn(tempFile(), testScope()), ReversingCipher, testScope())), database.documents(),
    )

    @Test fun `sin haber cargado nunca no hay cartelera`() = runBlocking {
        assertNull(repository().catalog.first())
    }

    @Test fun `al abrir sin conexión se ve la última cartelera`() = runBlocking {
        repository().refresh()
        server.close()
        val offline = repository()
        val failure = runCatching { offline.refresh() }.exceptionOrNull()!!.toFailure()
        assertEquals(Failure.Offline, failure)
        val catalog = offline.catalog.first()!!
        assertEquals(3, catalog.movies.size)
        assertEquals(40, catalog.showtimes.size)
        assertEquals("Desde 12 años", catalog.ageRating("12+")?.name)
    }

    @Test fun `si falla un dato principal, no se guarda una cartelera a medias`() = runBlocking {
        repository().refresh()
        answers["/api/movies/"] = "soon"
        answers -= "/api/functions/"
        val again = repository()
        assertTrue(runCatching { again.refresh() }.isFailure)
        assertEquals(3, again.catalog.first()!!.movies.size)
    }

    @Test fun `sin las explicaciones de edad la cartelera sigue funcionando`() = runBlocking {
        answers -= "/api/functions/catalog"
        val repository = repository()
        repository.refresh()
        assertEquals(3, repository.catalog.first()!!.movies.size)
        assertNull(repository.catalog.first()!!.ageRating("12+"))
    }
}
