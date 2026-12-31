package com.parkyfilms.app.movies

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.net.toUri
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.common.assetUrl
import com.parkyfilms.app.common.languageName
import com.parkyfilms.app.common.sharedPoster
import com.parkyfilms.app.common.text
import com.parkyfilms.app.common.value
import com.parkyfilms.app.navigation.Login
import com.parkyfilms.app.navigation.Reviews
import com.parkyfilms.app.navigation.Route
import com.parkyfilms.app.reviews.average
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.LinkRow
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.Poster
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.RoomTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.designsystem.theme.rememberTint
import com.parkyfilms.core.model.AgeRating
import com.parkyfilms.core.model.FormatGroup
import com.parkyfilms.core.model.Showtime
import com.parkyfilms.core.model.dayName
import com.parkyfilms.core.model.duration
import com.parkyfilms.core.model.longDay
import com.parkyfilms.core.model.money
import com.parkyfilms.core.model.shortWeekday
import java.time.LocalDate

@Composable
fun MovieScreen(movieId: Int, onBack: () -> Unit, onShowtime: (Showtime) -> Unit, open: (Route) -> Unit, favorites: FavoritesViewModel = hiltViewModel()) {
    val model = hiltViewModel<MovieViewModel, MovieViewModel.Factory> { it.create(movieId) }
    val state by model.state.collectAsStateWithLifecycle()
    val saved by favorites.state.collectAsStateWithLifecycle()
    val signedIn by favorites.signedIn.collectAsStateWithLifecycle()
    LifecycleResumeEffect(signedIn) { model.refresh(); favorites.refresh(); onPauseOrDispose {} }
    val movie = state.movie ?: return
    val facts = listOfNotNull(movie.genre, movie.minutes?.let(::duration), state.ageRating?.name ?: movie.ageRating)
    MoviePage("movie-$movieId", movie.title, movie.poster, facts, movie.trailer, onBack, {
        FavoriteButton(movie.title, movieId in saved.movies, movieId in saved.busy, { if (signedIn) favorites.toggle(movieId) else open(Login) }, Color.White)
    }) {
        saved.failure?.let { Notice(it.text(), Modifier.padding(horizontal = ParkyTheme.margin), if (it == Failure.Offline) NoticeKind.Offline else NoticeKind.Error) }
        About(movie.synopsis, movie.director, state.ageRating)
        state.failure?.let { Notice(it.text(), Modifier.padding(horizontal = ParkyTheme.margin), NoticeKind.Offline) }
        when {
            state.days.isNotEmpty() -> {
                Days(state.days, state.day, state.today, model::select)
                for (group in state.groups) Format(group, onShowtime)
            }
            state.loading -> Skeleton(Modifier.padding(horizontal = ParkyTheme.margin).fillMaxWidth().height(120.dp).loadingRegion(stringResource(R.string.loading)))
            else -> MessageState(ParkyIcon.Clock, stringResource(R.string.no_showtimes), stringResource(R.string.no_showtimes_help))
        }
        LinkRow(
            stringResource(R.string.reviews), { open(Reviews(movieId)) }, icon = ParkyIcon.Star,
            text = state.rating?.takeIf { it.count > 0 }?.let { stringResource(R.string.reviews_summary, average(it.average), pluralStringResource(R.plurals.review_count, it.count, it.count)) },
        )
    }
}

@Composable
fun UpcomingScreen(id: Int, onBack: () -> Unit, model: BillboardViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val catalog = state.content.value?.catalog ?: return
    val movie = catalog.upcoming.find { it.id == id } ?: return
    val rating = catalog.ageRating(movie.ageRating)
    MoviePage("soon-$id", movie.title, movie.poster, listOfNotNull(movie.genre, movie.minutes?.let(::duration), rating?.name ?: movie.ageRating), movie.trailer, onBack) {
        movie.releaseDate?.let { Notice(stringResource(R.string.opens_on, longDay(it)), Modifier.padding(horizontal = ParkyTheme.margin)) }
        About(movie.synopsis, movie.director, rating, movie.cast)
    }
}

/** Cabecera de sala con el póster y, debajo, el vestíbulo */
@Composable
private fun MoviePage(key: String, title: String, poster: String?, facts: List<String>, trailer: String?, onBack: () -> Unit, action: @Composable () -> Unit = {}, content: @Composable ColumnScope.() -> Unit) {
    val context = LocalContext.current
    val tint = rememberTint(assetUrl(poster))
    Column(Modifier.fillMaxSize()) {
        RoomTheme(tint) {
            Row(Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.background).statusBarsPadding().padding(horizontal = 6.dp, vertical = 4.dp), Arrangement.SpaceBetween) {
                IconButton(onBack) { ParkyIcon(ParkyIcon.Back, label = stringResource(R.string.back), tint = Color.White) }
                action()
            }
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).navigationBarsPadding().padding(bottom = 24.dp), Arrangement.spacedBy(20.dp)) {
            RoomTheme(tint) {
                Row(
                    Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.background).padding(start = ParkyTheme.margin, end = ParkyTheme.margin, bottom = 20.dp),
                    Arrangement.spacedBy(18.dp),
                    Alignment.Bottom,
                ) {
                    Poster(assetUrl(poster), Modifier.width(144.dp).sharedPoster(key))
                    Column(Modifier.weight(1f), Arrangement.spacedBy(6.dp)) {
                        Text(title, Modifier.semantics { heading() }, Color.White, style = MaterialTheme.typography.headlineMedium)
                        for (fact in facts) Text(fact, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                        if (trailer != null) ParkyButton(
                            stringResource(R.string.watch_trailer), { context.openTrailer(trailer) }, Modifier.padding(top = 4.dp), ButtonKind.Secondary, icon = ParkyIcon.Play,
                        )
                    }
                }
            }
            content()
        }
    }
}

private fun Context.openTrailer(id: String) {
    try {
        startActivity(Intent(Intent.ACTION_VIEW, "https://www.youtube.com/watch?v=$id".toUri()))
    } catch (_: ActivityNotFoundException) {
        // Sin navegador ni YouTube no hay dónde abrirlo
    }
}

@Composable
private fun About(synopsis: String?, director: String?, rating: AgeRating?, cast: List<String> = emptyList()) {
    var open by rememberSaveable { mutableStateOf(false) }
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Column(Modifier.fillMaxWidth().padding(horizontal = ParkyTheme.margin).then(if (ParkyTheme.reduceMotion) Modifier else Modifier.animateContentSize()), Arrangement.spacedBy(10.dp)) {
        synopsis?.let { Text(it, maxLines = if (open) Int.MAX_VALUE else 3, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyLarge) }
        if (open) {
            director?.let { Text(stringResource(R.string.director, it), color = muted, style = MaterialTheme.typography.bodyMedium) }
            if (cast.isNotEmpty()) Text(stringResource(R.string.cast, cast.joinToString(", ")), color = muted, style = MaterialTheme.typography.bodyMedium)
            rating?.let { Text(it.explanation, color = muted, style = MaterialTheme.typography.bodyMedium) }
        }
        Text(
            stringResource(if (open) R.string.read_less else R.string.read_more),
            Modifier.clip(MaterialTheme.shapes.small).clickable(role = Role.Button) { open = !open }.defaultMinSize(minHeight = 40.dp).padding(vertical = 8.dp),
            MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.titleSmall, textDecoration = TextDecoration.Underline,
        )
    }
}

@Composable
private fun Days(days: List<LocalDate>, selected: LocalDate?, today: LocalDate, onSelect: (LocalDate) -> Unit) {
    val scheme = MaterialTheme.colorScheme
    LazyRow(
        Modifier.selectableGroup(),
        contentPadding = PaddingValues(horizontal = ParkyTheme.margin),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        items(days, key = { it.toEpochDay() }) { day ->
            val on = day == selected
            val name = dayName(day, today)
            Column(
                Modifier
                    .clip(MaterialTheme.shapes.small)
                    .background(if (on) scheme.primary else scheme.surfaceContainer)
                    .selectable(on, role = Role.Tab) { onSelect(day) }
                    .semantics { contentDescription = name }
                    .defaultMinSize(minWidth = 58.dp, minHeight = 64.dp)
                    .padding(horizontal = 10.dp, vertical = 8.dp),
                Arrangement.Center,
                Alignment.CenterHorizontally,
            ) {
                val color = if (on) scheme.onPrimary else scheme.onSurface
                Text(if (day == today) stringResource(R.string.today) else shortWeekday(day).replaceFirstChar(Char::titlecase), color = color, style = MaterialTheme.typography.labelMedium)
                Text("${day.dayOfMonth}", color = color, style = dataStyle(22.sp))
            }
        }
    }
}

@Composable
private fun Format(group: FormatGroup, onShowtime: (Showtime) -> Unit) {
    Column(Modifier.fillMaxWidth().padding(horizontal = ParkyTheme.margin), Arrangement.spacedBy(10.dp)) {
        Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.Bottom) {
            Text(stringResource(R.string.format_language, group.format, languageName(group.language).lowercase()), Modifier.weight(1f).semantics { heading() }, ParkyTheme.colors.title, style = MaterialTheme.typography.titleLarge)
            Text(stringResource(R.string.from_price, money(group.fromPrice)), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (showtime in group.showtimes) Stub(showtime, showtime.room, { onShowtime(showtime) }, Modifier.defaultMinSize(minWidth = 96.dp))
        }
    }
}
