package com.parkyfilms.app

import com.parkyfilms.app.common.CinemaClock
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.value
import com.parkyfilms.app.movies.BillboardViewModel
import com.parkyfilms.app.movies.MovieViewModel
import com.parkyfilms.core.data.catalog.CatalogRepository
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ReviewPage
import com.parkyfilms.core.model.Movie
import com.parkyfilms.core.model.Promotion
import com.parkyfilms.core.model.ReviewList
import com.parkyfilms.core.model.ReviewStats
import java.io.IOException
import java.time.LocalDateTime
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class MoviesTest {
    @get:Rule val main = MainDispatcherRule()
    private class PicksApi : FakeApi() {
        var picks = listOf(movie(2, "Hechizo"), movie(99, "Fuera de cartelera"), movie(1, "Duna"))
        override suspend fun recommendations() = answer(picks)
        override suspend fun reviews(movieId: Int, page: Int, limit: Int) = ReviewPage(ReviewList(stats = ReviewStats(12, 4.3)))
    }

    private val api = PicksApi()
    private val session = testSession()
    private val catalog = CatalogRepository(api, FakeDocuments())
    private var now: LocalDateTime = TODAY.atTime(10, 0)
    private val clock = CinemaClock { now }

    private fun billboard() = BillboardViewModel(catalog, clock, api, session)

    @Test fun `carga la cartelera al abrir`() = runTest {
        val state = billboard().apply { refresh() }.state.value
        assertEquals(listOf("Duna", "Hechizo"), state.content.value?.entries?.map { it.movie.title })
        assertNull(state.failure)
    }

    @Test fun `sin nada guardado y sin conexión, ofrece reintentar`() = runTest {
        api.offline = true
        val model = billboard().apply { refresh() }
        assertEquals(Load.Failed(Failure.Offline), model.state.value.content)
        api.offline = false
        model.refresh()
        assertTrue(model.state.value.content is Load.Ready)
    }

    @Test fun `si se corta la conexión, la cartelera sigue y se avisa`() = runTest {
        val model = billboard().apply { refresh() }
        api.offline = true
        model.refresh()
        assertEquals(2, model.state.value.content.value?.entries?.size)
        assertEquals(Failure.Offline, model.state.value.failure)
    }

    @Test fun `las elegidas salen en el orden del servidor, solo con la cuenta abierta`() = runTest {
        val model = billboard().apply { refresh() }
        assertEquals(emptyList<Movie>(), model.state.value.picks)
        session.signIn(ANA, "token")
        model.refresh()
        assertEquals(listOf("Hechizo", "Duna"), model.state.value.picks.map { it.title })
        session.signOut()
        assertEquals(emptyList<Movie>(), model.state.value.picks)
    }

    @Test fun `sin sugerencias o si fallan, la cartelera no dice nada`() = runTest {
        session.signIn(ANA, "token")
        val failing = object : FakeApi() { override suspend fun recommendations(): List<Movie> = throw java.io.IOException("sin red") }
        val model = BillboardViewModel(CatalogRepository(failing, FakeDocuments()), clock, failing, session).apply { refresh() }
        assertTrue(model.state.value.content is Load.Ready)
        assertNull(model.state.value.failure)
        assertEquals(emptyList<Movie>(), model.state.value.picks)
        api.picks = emptyList()
        assertEquals(emptyList<Movie>(), billboard().apply { refresh() }.state.value.picks)
    }

    @Test fun `las promociones se ven y, si fallan después, se quedan las que había`() = runTest {
        api.promotions = listOf(Promotion("matine", "entradas", "Matiné", "20 % menos", "De lunes a viernes.", listOf(1, 2, 3, 4, 5), today = true))
        val model = billboard().apply { refresh() }
        assertEquals(listOf("Matiné"), model.state.value.promotions.map { it.name })
        api.offline = true
        model.refresh()
        assertEquals(1, model.state.value.promotions.size)
    }

    @Test fun `busca por título y filtra por género a la vez`() = runTest {
        val model = billboard().apply { refresh() }
        model.search("e")
        assertEquals(listOf("Hechizo"), model.state.value.results.map { it.movie.title })
        model.search("")
        model.toggleGenre("Ciencia Ficción")
        assertEquals(listOf("Duna"), model.state.value.results.map { it.movie.title })
        model.toggleGenre("Ciencia Ficción")
        assertEquals(2, model.state.value.results.size)
    }

    @Test fun `la ficha abre en el primer día con funciones y deja cambiarlo`() = runTest {
        api.showtimes = listOf(showtime("a"), showtime("b", day = TODAY.plusDays(2), format = "3D"))
        catalog.refresh()
        val model = MovieViewModel(1, catalog, clock, api)
        assertEquals("Duna", model.state.value.movie?.title)
        assertEquals(12, model.state.value.rating?.count)
        assertEquals(TODAY, model.state.value.day)
        model.select(TODAY.plusDays(2))
        assertEquals(listOf("3D"), model.state.value.groups.map { it.format })
    }

    @Test fun `una función que ya empezó desaparece de la ficha`() = runTest {
        catalog.refresh()
        now = TODAY.atTime(19, 51)
        assertTrue(MovieViewModel(1, catalog, clock, api).state.value.days.isEmpty())
    }
}
