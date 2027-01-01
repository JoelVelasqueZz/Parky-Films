package com.parkyfilms.app.movies

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.common.CinemaClock
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.today
import com.parkyfilms.app.common.value
import com.parkyfilms.core.data.catalog.Catalog
import com.parkyfilms.core.data.catalog.CatalogRepository
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.BillboardEntry
import com.parkyfilms.core.model.Movie
import com.parkyfilms.core.model.Promotion
import com.parkyfilms.core.model.billboard
import com.parkyfilms.core.model.matches
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.LocalDate
import javax.inject.Inject
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class BillboardContent(val catalog: Catalog, val entries: List<BillboardEntry>, val today: LocalDate) {
    val genres: List<String> = entries.mapNotNull { it.movie.genre }.distinct().sorted()
}

data class BillboardState(
    val content: Load<BillboardContent> = Load.Loading,
    val refreshing: Boolean = false,
    /** Hay una cartelera guardada, pero no se pudo traer la de ahora */
    val failure: Failure? = null,
    val query: String = "",
    val genre: String? = null,
    /** «Elegidas para ti». Vacía si nadie entró, si el servidor no sugiere nada o si no se pudo preguntar */
    val picks: List<Movie> = emptyList(),
    val promotions: List<Promotion> = emptyList(),
) {
    val results: List<BillboardEntry>
        get() = content.value?.entries.orEmpty().filter { (genre == null || it.movie.genre == genre) && it.movie.matches(query) }
}

@HiltViewModel
class BillboardViewModel @Inject constructor(private val catalog: CatalogRepository, private val clock: CinemaClock, private val api: ParkyApi, private val session: SessionStore) : ViewModel() {
    /** Son de una persona: al salir o cambiar de cuenta dejan de verse */
    private data class Picks(val owner: Int? = null, val movies: List<Int> = emptyList())
    private data class Inputs(val refreshing: Boolean = false, val failure: Failure? = null, val query: String = "", val genre: String? = null, val promotions: List<Promotion> = emptyList())

    private val inputs = MutableStateFlow(Inputs())
    private val picks = MutableStateFlow(Picks())
    private var job: Job? = null

    val state = combine(catalog.catalog, inputs, picks, session.state) { known, input, picked, now ->
        val content = when {
            known != null -> Load.Ready(BillboardContent(known, billboard(known.movies, known.showtimes, clock.now()), clock.today))
            input.failure != null && !input.refreshing -> Load.Failed(input.failure)
            else -> Load.Loading
        }
        BillboardState(content, input.refreshing, input.failure.takeIf { known != null }, input.query, input.genre,
            if (now.user == null || now.user?.id != picked.owner) emptyList() else picked.movies.mapNotNull { id -> known?.movies?.find { it.id == id } },
            input.promotions,
        )
    }.stateIn(viewModelScope, SharingStarted.Eagerly, BillboardState())

    fun refresh() {
        if (job?.isActive == true) return
        inputs.update { it.copy(refreshing = true) }
        job = viewModelScope.launch {
            launch { pick() }
            // Otro extra: sin respuesta, se queda lo que había
            launch { load { api.promotions() }.value?.let { promotions -> inputs.update { it.copy(promotions = promotions) } } }
            val result = load { catalog.refresh() }
            inputs.update { it.copy(refreshing = false, failure = (result as? Load.Failed)?.failure) }
        }
    }

    /** Es un extra: si falla, la cartelera sigue sin decir nada */
    private suspend fun pick() {
        val owner = session.current().user?.id ?: return
        picks.value = Picks(owner, load { api.recommendations().map { it.id } }.value.orEmpty().take(PICKS))
    }

    fun search(query: String) = inputs.update { it.copy(query = query) }

    /** Tocar el género elegido lo quita */
    fun toggleGenre(genre: String) = inputs.update { it.copy(genre = genre.takeIf { g -> g != it.genre }) }

    private companion object {
        /** Las mismas que enseña la web */
        const val PICKS = 6
    }
}
