package com.parkyfilms.app.movies

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.common.CinemaClock
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.today
import com.parkyfilms.core.data.catalog.CatalogRepository
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.model.AgeRating
import com.parkyfilms.core.model.FormatGroup
import com.parkyfilms.core.model.Movie
import com.parkyfilms.core.model.Showtime
import com.parkyfilms.core.model.formatGroups
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.LocalDate
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class MovieState(
    val movie: Movie? = null,
    val ageRating: AgeRating? = null,
    val today: LocalDate = LocalDate.MIN,
    val days: List<LocalDate> = emptyList(),
    val day: LocalDate? = null,
    val groups: List<FormatGroup> = emptyList(),
    val loading: Boolean = true,
    /** Los horarios son los últimos que se conocen */
    val failure: Failure? = null,
)

@HiltViewModel(assistedFactory = MovieViewModel.Factory::class)
class MovieViewModel @AssistedInject constructor(
    @Assisted private val movieId: Int,
    private val catalog: CatalogRepository,
    private val clock: CinemaClock,
) : ViewModel() {
    @AssistedFactory
    interface Factory { fun create(movieId: Int): MovieViewModel }

    private data class Inputs(val showtimes: List<Showtime>? = null, val day: LocalDate? = null, val loading: Boolean = true, val failure: Failure? = null)

    private val inputs = MutableStateFlow(Inputs())

    val state = combine(catalog.catalog, inputs) { known, input ->
        val movie = known?.movies?.find { it.id == movieId }
        val showtimes = (input.showtimes ?: known?.showtimes.orEmpty().filter { it.movieId == movieId }).filter { it.startsAt > clock.now() }
        val days = showtimes.map { it.date }.distinct().sorted()
        val day = input.day?.takeIf { it in days } ?: days.firstOrNull()
        MovieState(
            movie, known?.ageRating(movie?.ageRating), clock.today, days, day,
            formatGroups(showtimes.filter { it.date == day }), input.loading, input.failure,
        )
    }.stateIn(viewModelScope, SharingStarted.Eagerly, MovieState())

    init { refresh() }

    /** Los asientos libres cambian a cada rato: se piden al entrar y al volver */
    fun refresh() {
        viewModelScope.launch {
            val result = load { catalog.showtimesOf(movieId) }
            inputs.update {
                when (result) {
                    is Load.Ready -> it.copy(showtimes = result.value, loading = false, failure = null)
                    is Load.Failed -> it.copy(loading = false, failure = result.failure)
                    Load.Loading -> it
                }
            }
        }
    }

    fun select(day: LocalDate) = inputs.update { it.copy(day = day) }
}
