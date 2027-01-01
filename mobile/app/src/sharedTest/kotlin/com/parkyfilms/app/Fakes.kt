package com.parkyfilms.app

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.emptyPreferences
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.TokenCipher
import com.parkyfilms.core.data.storage.Document
import com.parkyfilms.core.data.storage.DocumentDao
import com.parkyfilms.core.model.AgeRating
import com.parkyfilms.core.model.CatalogInfo
import com.parkyfilms.core.model.Movie
import com.parkyfilms.core.model.Promotion
import com.parkyfilms.core.model.Showtime
import com.parkyfilms.core.model.UpcomingMovie
import com.parkyfilms.core.model.User
import java.io.IOException
import java.lang.reflect.Proxy
import java.time.LocalDate
import java.time.LocalTime
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.TestDispatcher
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.junit.rules.TestWatcher
import org.junit.runner.Description

/** Falla con un aviso claro si la prueba llama a algo que no preparó */
private val unprepared = Proxy.newProxyInstance(ParkyApi::class.java.classLoader, arrayOf(ParkyApi::class.java)) { _, method, _ ->
    error("La prueba no preparó ${method.name}")
} as ParkyApi

val ANA = User(7, "Ana Vera", "ana@cine.test")

val TODAY: LocalDate = LocalDate.of(2026, 12, 30)

fun movie(id: Int, title: String = "Película $id", genre: String = "Drama") = Movie(id, title, genre = genre, minutes = 100, ageRating = "12+")

fun showtime(id: String, movie: Int = 1, day: LocalDate = TODAY, time: String = "19:50", left: Int = 40, format: String = "2D") =
    Showtime(id, movie, day, LocalTime.parse(time), room = "Sala 4", price = 5.5, seatsLeft = left, format = format, language = "doblada")

open class FakeApi : ParkyApi by unprepared {
    var offline = false
    var movies = listOf(movie(1, "Duna", "Ciencia Ficción"), movie(2, "Hechizo", "Animación"))
    var showtimes = listOf(showtime("a", 1), showtime("b", 2, TODAY.plusDays(1)))
    var requests = 0

    protected fun <T> answer(value: T): T {
        requests++
        if (offline) throw IOException("sin red")
        return value
    }

    var promotions = emptyList<Promotion>()
    override suspend fun promotions() = if (offline) throw IOException("sin red") else promotions
    override suspend fun movies() = answer(movies)
    override suspend fun showtimes() = answer(showtimes)
    override suspend fun showtimesOf(movieId: Int) = answer(showtimes.filter { it.movieId == movieId })
    override suspend fun upcoming() = answer(listOf(UpcomingMovie(9, "Jumanji")))
    override suspend fun catalogInfo() = answer(CatalogInfo(listOf(AgeRating("12+", "Desde 12 años", "Recomendada a partir de los 12 años."))))
}

class FakeDocuments : DocumentDao {
    private val saved = mutableMapOf<String, Document>()
    /** Mientras no se complete, escribir en el teléfono no termina */
    var gate: CompletableDeferred<Unit>? = null
    override suspend fun find(name: String) = saved[name]
    override suspend fun save(document: Document) { gate?.await(); saved[document.name] = document }
    override suspend fun delete(name: String) { gate?.await(); saved.remove(name) }
    fun everything() = saved.values.joinToString { it.json }
}

@OptIn(ExperimentalCoroutinesApi::class)
class MainDispatcherRule(val dispatcher: TestDispatcher = UnconfinedTestDispatcher()) : TestWatcher() {
    override fun starting(description: Description) = Dispatchers.setMain(dispatcher)
    override fun finished(description: Description) = Dispatchers.resetMain()
}

private object PlainCipher : TokenCipher {
    override fun encrypt(text: String) = text
    override fun decrypt(text: String) = text
}

/** Guarda en memoria: no hace falta un archivo por prueba */
class FakePreferences : DataStore<Preferences> {
    private val state = MutableStateFlow(emptyPreferences())
    override val data = state
    override suspend fun updateData(transform: suspend (t: Preferences) -> Preferences) = transform(state.value).also { state.value = it }
}

fun testSession() = SessionStore(FakePreferences(), PlainCipher, CoroutineScope(Dispatchers.Unconfined))
