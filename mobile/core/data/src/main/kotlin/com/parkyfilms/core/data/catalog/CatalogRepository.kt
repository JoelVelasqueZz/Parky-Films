package com.parkyfilms.core.data.catalog

import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.storage.DocumentDao
import com.parkyfilms.core.data.storage.read
import com.parkyfilms.core.data.storage.write
import com.parkyfilms.core.model.AgeRating
import com.parkyfilms.core.model.InstantSerializer
import com.parkyfilms.core.model.Movie
import com.parkyfilms.core.model.Rates
import com.parkyfilms.core.model.Showtime
import com.parkyfilms.core.model.UpcomingMovie
import java.io.IOException
import java.time.Instant
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable

@Serializable
data class Catalog(
    val movies: List<Movie>,
    val showtimes: List<Showtime>,
    val upcoming: List<UpcomingMovie>,
    val ageRatings: List<AgeRating> = emptyList(),
    @Serializable(InstantSerializer::class) val savedAt: Instant,
) {
    fun ageRating(id: String?): AgeRating? = ageRatings.find { it.id == id }
}

/** La cartelera completa. Se guarda en el teléfono cada vez que se carga bien */
@Singleton
class CatalogRepository @Inject constructor(private val api: ParkyApi, private val documents: DocumentDao) {
    private val memory = MutableStateFlow<Catalog?>(null)
    private val lock = Mutex()
    private var loaded = false

    /** La última que se conoce, o `null` si nunca se cargó */
    val catalog: Flow<Catalog?> = flow { restore(); emitAll(memory) }

    /** Trae la cartelera de hoy. Si falla, la anterior se conserva */
    suspend fun refresh() {
        restore()
        val fresh = coroutineScope {
            val movies = async { api.movies() }
            val showtimes = async { api.showtimes() }
            val upcoming = async { api.upcoming() }
            val info = async { optional { api.catalogInfo().ageRatings } }
            Catalog(movies.await(), showtimes.await(), upcoming.await(), info.await() ?: memory.value?.ageRatings.orEmpty(), Instant.now())
        }
        memory.value = fresh
        documents.write(NAME, fresh)
    }

    suspend fun showtimesOf(movieId: Int): List<Showtime> = api.showtimesOf(movieId)

    private var rates: Rates? = null

    /** Las reglas del cine. Sin conexión se usan las de siempre: el servidor decide igual */
    suspend fun rates(): Rates = rates ?: optional { api.rates() }?.also { rates = it } ?: Rates()

    private suspend fun restore() = lock.withLock {
        if (!loaded) {
            memory.value = documents.read(NAME)
            loaded = true
        }
    }

    private suspend fun <T> optional(block: suspend () -> T): T? = try { block() } catch (_: IOException) { null }

    private companion object {
        const val NAME = "catalog"
    }
}
