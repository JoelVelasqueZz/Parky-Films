package com.parkyfilms.app.movies

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.assetUrl
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.text
import com.parkyfilms.core.data.favorites.FavoritesRepository
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTopBar
import com.parkyfilms.core.designsystem.component.Poster
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.model.Favorite
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class FavoritesState(
    /** Las que había al abrir: quitar una no la hace desaparecer de golpe, así se puede deshacer */
    val list: Load<List<Favorite>> = Load.Loading,
    val movies: Set<Int> = emptySet(),
    val busy: Set<Int> = emptySet(),
    val failure: Failure? = null,
)

@HiltViewModel
class FavoritesViewModel @Inject constructor(private val favorites: FavoritesRepository, session: SessionStore) : ViewModel() {
    private val mutable = MutableStateFlow(FavoritesState())
    val state = combine(mutable, favorites.movies) { now, movies -> now.copy(movies = movies) }.stateIn(viewModelScope, SharingStarted.Eagerly, FavoritesState())

    val signedIn = session.state.map { it.user != null }.stateIn(viewModelScope, SharingStarted.Eagerly, false)

    fun refresh() {
        viewModelScope.launch {
            val result = load { favorites.refresh() }
            // Lo que ya se veía no se pierde por un corte
            mutable.update { if (result is Load.Failed && it.list is Load.Ready) it.copy(failure = result.failure) else it.copy(list = result, failure = null) }
        }
    }

    fun toggle(movieId: Int) {
        if (movieId in mutable.value.busy) return
        val wanted = movieId !in state.value.movies
        mutable.update { it.copy(busy = it.busy + movieId, failure = null) }
        viewModelScope.launch {
            val result = load { favorites.set(movieId, wanted) }
            mutable.update { it.copy(busy = it.busy - movieId, failure = (result as? Load.Failed)?.failure) }
        }
    }
}

/** El corazón se rellena al guardarla, y su nombre dice qué hará el toque */
@Composable
fun FavoriteButton(title: String, saved: Boolean, busy: Boolean, onToggle: () -> Unit, tint: Color = MaterialTheme.colorScheme.primary) = IconButton(onToggle, enabled = !busy) {
    ParkyIcon(if (saved) ParkyIcon.HeartFull else ParkyIcon.Heart, label = stringResource(if (saved) R.string.favorite_remove else R.string.favorite_add, title), tint = tint)
}

@Composable
fun FavoritesScreen(onBack: () -> Unit, onMovie: (Int) -> Unit, onBillboard: () -> Unit, model: FavoritesViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    LifecycleResumeEffect(Unit) { model.refresh(); onPauseOrDispose {} }
    Column(Modifier.fillMaxSize()) {
        ParkyTopBar(stringResource(R.string.favorites), onBack, stringResource(R.string.back))
        when (val list = state.list) {
            Load.Loading -> Column(Modifier.padding(ParkyTheme.margin).loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(12.dp)) { repeat(4) { Skeleton(Modifier.fillMaxWidth().height(96.dp)) } }
            is Load.Failed -> FailureState(list.failure, model::refresh)
            is Load.Ready -> if (list.value.isEmpty()) MessageState(ParkyIcon.Heart, stringResource(R.string.no_favorites), stringResource(R.string.no_favorites_help)) {
                ParkyButton(stringResource(R.string.see_billboard), onBillboard)
            } else LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp + WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding())) {
                state.failure?.let { item { Notice(it.text(), Modifier.padding(ParkyTheme.margin), if (it == Failure.Offline) NoticeKind.Offline else NoticeKind.Error) } }
                items(list.value, key = { it.movieId }) { movie ->
                    Row(Modifier.fillMaxWidth().padding(start = ParkyTheme.margin, end = 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                        Row(Modifier.weight(1f).clickable(role = Role.Button) { onMovie(movie.movieId) }.padding(vertical = 10.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
                            Poster(assetUrl(movie.poster), Modifier.width(56.dp))
                            Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
                                Text(movie.title, color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleMedium)
                                listOfNotNull(movie.genre, movie.year?.toString()).takeIf { it.isNotEmpty() }?.let { Text(it.joinToString(", "), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
                            }
                        }
                        FavoriteButton(movie.title, movie.movieId in state.movies, movie.movieId in state.busy, { model.toggle(movie.movieId) })
                    }
                    HorizontalDivider(Modifier.padding(horizontal = ParkyTheme.margin), color = MaterialTheme.colorScheme.outlineVariant)
                }
            }
        }
    }
}
