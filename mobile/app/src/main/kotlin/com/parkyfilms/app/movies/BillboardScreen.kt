package com.parkyfilms.app.movies

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.common.PromotionRow
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.assetUrl
import com.parkyfilms.app.common.languageName
import com.parkyfilms.app.common.sharedPoster
import com.parkyfilms.app.common.value
import com.parkyfilms.app.navigation.Search
import com.parkyfilms.core.data.catalog.Catalog
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.component.Poster
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.ShowtimeStub
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.StubKind
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.Brand
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.RoomTheme
import com.parkyfilms.core.designsystem.theme.rememberTint
import com.parkyfilms.core.model.BillboardEntry
import com.parkyfilms.core.model.Movie
import com.parkyfilms.core.model.Showtime
import com.parkyfilms.core.model.UpcomingMovie
import com.parkyfilms.core.model.atCinema
import com.parkyfilms.core.model.clock
import com.parkyfilms.core.model.dayInText
import com.parkyfilms.core.model.dayName
import com.parkyfilms.core.model.duration
import com.parkyfilms.core.model.longDay
import java.time.LocalDate

/** A dónde lleva la cartelera */
class MovieLinks(
    val onMovie: (Int) -> Unit,
    val onUpcoming: (Int) -> Unit,
    val onShowtime: (Showtime) -> Unit,
    val onSearch: () -> Unit,
    val onTastes: () -> Unit,
)

@Composable
fun BillboardScreen(links: MovieLinks, padding: PaddingValues, model: BillboardViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    LifecycleResumeEffect(Unit) { model.refresh(); onPauseOrDispose {} }
    BillboardContent(state, links, padding, model::refresh)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BillboardContent(state: BillboardState, links: MovieLinks, padding: PaddingValues, onRefresh: () -> Unit) {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    val poster = state.content.value?.entries?.firstOrNull { it.day != null }?.movie?.poster
    PullToRefreshBox(state.refreshing && state.content !is Load.Loading, onRefresh, Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = padding.calculateBottomPadding() + 24.dp)) {
            when (val content = state.content) {
                Load.Loading -> item { BillboardSkeleton() }
                is Load.Failed -> {
                    item { Header(null, links) {} }
                    item { FailureState(content.failure, onRefresh) }
                }
                is Load.Ready -> {
                    val (catalog, entries, today) = content.value
                    val featured = entries.firstOrNull { it.day != null }
                    item(key = "header") {
                        Header(featured?.movie?.poster, links) {
                            featured?.let { Featured(it, catalog, dayLabel(it, today), links) }
                        }
                    }
                    if (state.failure != null) item(key = "stale") { StaleNotice(state.failure, catalog, today) }
                    if (state.promotions.isNotEmpty()) item(key = "promotions") { PromotionRow(state.promotions, Modifier.padding(top = 20.dp, bottom = 4.dp)) }
                    item(key = "tabs") { ParkyTabs(listOf(R.string.now_showing, R.string.coming_soon), tab) { tab = it } }
                    if (tab == 0) {
                        entries(entries.filter { it != featured }, catalog, today, links, featured?.day)
                        if (state.picks.isNotEmpty()) item(key = "picks") { Picks(state.picks, links) }
                    } else items(catalog.upcoming, key = { "soon-${it.id}" }) { UpcomingRow(it, links) }
                }
            }
        }
        StatusStrip(assetUrl(poster))
    }
}

/** La hora del sistema se sigue leyendo cuando la lista pasa por debajo */
@Composable
private fun StatusStrip(poster: String?) = RoomTheme(rememberTint(poster)) {
    Spacer(Modifier.fillMaxWidth().windowInsetsTopHeight(WindowInsets.statusBars).background(MaterialTheme.colorScheme.background))
}

/** [said]: el día que ya se lee más arriba; las filas solo dicen el suyo si es otro */
fun LazyListScope.entries(entries: List<BillboardEntry>, catalog: Catalog, today: LocalDate, links: MovieLinks, said: LocalDate? = today) =
    items(entries, key = { "movie-${it.movie.id}" }) { EntryRow(it, catalog, dayLabel(it, today).takeIf { _ -> it.day != said }, links) }

@Composable
private fun dayLabel(entry: BillboardEntry, today: LocalDate): String =
    entry.day?.let { dayName(it, today) } ?: stringResource(R.string.no_showtimes_yet)

/** La cabecera es la sala: oscura y con el color de la película destacada */
@Composable
private fun Header(poster: String?, links: MovieLinks, content: @Composable () -> Unit) {
    RoomTheme(rememberTint(assetUrl(poster))) {
        Column(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(bottomStart = 22.dp, bottomEnd = 22.dp))
                .background(MaterialTheme.colorScheme.background)
                .statusBarsPadding()
                .padding(bottom = 20.dp),
        ) {
            Row(Modifier.fillMaxWidth().padding(start = ParkyTheme.margin, end = 8.dp, top = 8.dp, bottom = 8.dp), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                Box(Modifier.size(34.dp).clip(RoundedCornerShape(9.dp)).background(Brand.Green), Alignment.Center) {
                    Image(painterResource(R.drawable.ic_launcher_foreground), null, Modifier.requiredSize(66.dp))
                }
                Text(stringResource(R.string.app_name), Modifier.weight(1f).semantics { heading() }, Color.White, style = MaterialTheme.typography.titleLarge)
                IconButton(links.onSearch) { ParkyIcon(ParkyIcon.Search, label = stringResource(R.string.search), tint = Color.White) }
            }
            content()
        }
    }
}

@Composable
private fun Featured(entry: BillboardEntry, catalog: Catalog, day: String, links: MovieLinks) {
    val movie = entry.movie
    Column(Modifier.fillMaxWidth()) {
        Row(
            Modifier.fillMaxWidth().clickable(role = Role.Button) { links.onMovie(movie.id) }.padding(horizontal = ParkyTheme.margin, vertical = 8.dp),
            Arrangement.spacedBy(18.dp),
            Alignment.Bottom,
        ) {
            Poster(assetUrl(movie.poster), Modifier.width(164.dp).sharedPoster("movie-${movie.id}"))
            Column(Modifier.weight(1f), Arrangement.spacedBy(6.dp)) {
                Text(movie.title, color = Color.White, style = MaterialTheme.typography.headlineMedium)
                movie.minutes?.let { Text(duration(it), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
                (catalog.ageRating(movie.ageRating)?.name ?: movie.ageRating)?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
            }
        }
        Text(day, Modifier.padding(horizontal = ParkyTheme.margin, vertical = 8.dp), Color.White, style = MaterialTheme.typography.titleMedium)
        StubRow(entry.showtimes, links.onShowtime, StubKind.Highlight)
    }
}

@Composable
private fun StubRow(showtimes: List<Showtime>, onShowtime: (Showtime) -> Unit, kind: StubKind = StubKind.Normal, start: Dp = ParkyTheme.margin) {
    Row(Modifier.horizontalScroll(rememberScrollState()).padding(start = start, end = ParkyTheme.margin), Arrangement.spacedBy(8.dp)) {
        for (showtime in showtimes) Stub(showtime, showtime.format, { onShowtime(showtime) }, kind = kind)
    }
}

/** Un horario con sus palabras: agotado y pocas entradas se dicen, no solo se colorean */
@Composable
fun Stub(showtime: Showtime, detail: String, onClick: () -> Unit, modifier: Modifier = Modifier, kind: StubKind = StubKind.Normal) {
    val left = pluralStringResource(R.plurals.seats_left, showtime.seatsLeft, showtime.seatsLeft)
    val soldOut = stringResource(R.string.sold_out)
    val status = when { showtime.soldOut -> soldOut; showtime.fewSeats -> left; else -> "" }
    ShowtimeStub(
        time = clock(showtime.time),
        detail = status.ifEmpty { detail },
        description = listOf(clock(showtime.time), showtime.format, languageName(showtime.language), status).filter { it.isNotEmpty() }.joinToString(", "),
        onClick = onClick,
        modifier = modifier,
        kind = when { showtime.soldOut -> StubKind.SoldOut; showtime.fewSeats && kind == StubKind.Normal -> StubKind.Few; else -> kind },
    )
}

@Composable
fun ParkyTabs(labels: List<Int>, selected: Int, onSelect: (Int) -> Unit) {
    PrimaryTabRow(selected, Modifier.padding(top = 8.dp), containerColor = Color.Transparent, divider = {}) {
        labels.forEachIndexed { i, label ->
            Tab(
                i == selected, { onSelect(i) }, Modifier.heightIn(min = 48.dp),
                selectedContentColor = ParkyTheme.colors.title, unselectedContentColor = MaterialTheme.colorScheme.onSurfaceVariant,
            ) { Text(stringResource(label), Modifier.padding(horizontal = 8.dp, vertical = 14.dp), textAlign = TextAlign.Center, style = MaterialTheme.typography.titleMedium) }
        }
    }
}

@Composable
private fun EntryRow(entry: BillboardEntry, catalog: Catalog, day: String?, links: MovieLinks) {
    val movie = entry.movie
    Column {
        Row(Modifier.fillMaxWidth().padding(vertical = 16.dp)) {
            Poster(
                assetUrl(movie.poster),
                Modifier.padding(start = ParkyTheme.margin).width(84.dp).sharedPoster("movie-${movie.id}").clickable { links.onMovie(movie.id) },
            )
            Column(Modifier.weight(1f)) {
                Column(Modifier.fillMaxWidth().clickable(role = Role.Button) { links.onMovie(movie.id) }.padding(start = 14.dp, end = ParkyTheme.margin, bottom = 10.dp), Arrangement.spacedBy(3.dp)) {
                    Text(movie.title, color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleLarge.copy(fontSize = 18.sp, lineHeight = 22.sp))
                    Text(movieFacts(movie, catalog), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                    day?.let { Text(it, color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleSmall) }
                }
                StubRow(entry.showtimes, links.onShowtime, start = 14.dp)
            }
        }
        HorizontalDivider(Modifier.padding(horizontal = ParkyTheme.margin), color = MaterialTheme.colorScheme.outlineVariant)
    }
}

/** Al final, para no estorbar a quien viene por una hora concreta */
@Composable
private fun Picks(movies: List<Movie>, links: MovieLinks) {
    // Con letra grande la columna crece: si no, los títulos se parten a mitad de palabra
    val width = 112.dp * LocalDensity.current.fontScale.coerceIn(1f, 1.6f)
    Column(Modifier.padding(top = 28.dp), Arrangement.spacedBy(12.dp)) {
        SectionTitle(stringResource(R.string.picks), Modifier.padding(horizontal = ParkyTheme.margin))
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = ParkyTheme.margin), Arrangement.spacedBy(12.dp)) {
            for (movie in movies) Column(Modifier.width(width).clickable(role = Role.Button) { links.onMovie(movie.id) }, Arrangement.spacedBy(6.dp)) {
                Poster(assetUrl(movie.poster), Modifier.fillMaxWidth())
                Text(movie.title, color = ParkyTheme.colors.title, maxLines = 2, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleSmall)
            }
        }
        ParkyTextButton(stringResource(R.string.picks_change), links.onTastes, Modifier.padding(start = 8.dp))
    }
}

fun movieFacts(movie: Movie, catalog: Catalog): String =
    listOfNotNull(movie.minutes?.let(::duration), (catalog.ageRating(movie.ageRating)?.name ?: movie.ageRating)?.lowercase()).joinToString(", ")

@Composable
private fun UpcomingRow(movie: UpcomingMovie, links: MovieLinks) {
    Column(Modifier.clickable(role = Role.Button) { links.onUpcoming(movie.id) }) {
        Row(Modifier.fillMaxWidth().padding(horizontal = ParkyTheme.margin, vertical = 16.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            Poster(assetUrl(movie.poster), Modifier.width(84.dp).sharedPoster("soon-${movie.id}"))
            Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
                Text(movie.title, color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleLarge.copy(fontSize = 18.sp, lineHeight = 22.sp))
                movie.genre?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall) }
                movie.releaseDate?.let { Text(stringResource(R.string.opens_on, longDay(it)), style = MaterialTheme.typography.titleSmall) }
                if (movie.presale) Text(stringResource(R.string.presale), color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.titleSmall)
            }
        }
        HorizontalDivider(Modifier.padding(horizontal = ParkyTheme.margin), color = MaterialTheme.colorScheme.outlineVariant)
    }
}

@Composable
private fun StaleNotice(failure: Failure, catalog: Catalog, today: LocalDate) {
    val saved = catalog.savedAt.atCinema()
    Notice(
        stringResource(R.string.stale_billboard, dayInText(saved.toLocalDate(), today), clock(saved.toLocalTime())),
        Modifier.padding(start = ParkyTheme.margin, end = ParkyTheme.margin, top = 16.dp),
        NoticeKind.Offline,
        stringResource(if (failure == Failure.Offline) R.string.error_offline_title else R.string.error_title),
    )
}

@Composable
private fun BillboardSkeleton() {
    Column(Modifier.statusBarsPadding().padding(ParkyTheme.margin).loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(18.dp)) {
        Skeleton(Modifier.width(180.dp).height(30.dp))
        Skeleton(Modifier.width(164.dp).height(246.dp), MaterialTheme.shapes.medium)
        Skeleton(Modifier.fillMaxWidth().height(52.dp))
        repeat(3) {
            Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Skeleton(Modifier.width(84.dp).height(126.dp), MaterialTheme.shapes.medium)
                Column(Modifier.weight(1f), Arrangement.spacedBy(10.dp)) {
                    Skeleton(Modifier.fillMaxWidth(0.8f).height(20.dp)); Skeleton(Modifier.fillMaxWidth(0.5f).height(16.dp)); Skeleton(Modifier.fillMaxWidth().height(52.dp))
                }
            }
        }
    }
}
