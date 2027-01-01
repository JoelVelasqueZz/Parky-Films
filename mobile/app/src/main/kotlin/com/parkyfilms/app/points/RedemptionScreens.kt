package com.parkyfilms.app.points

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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import coil3.compose.AsyncImage
import com.parkyfilms.app.R
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.ProductImage
import com.parkyfilms.app.common.assetUrl
import com.parkyfilms.app.common.text
import com.parkyfilms.app.navigation.RedemptionView
import com.parkyfilms.app.navigation.Route
import com.parkyfilms.app.tickets.FullBrightness
import com.parkyfilms.app.tickets.QrCode
import com.parkyfilms.app.tickets.ShowPage
import com.parkyfilms.app.tickets.TicketPaper
import com.parkyfilms.app.tickets.rememberNow
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTopBar
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.Brand
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.Redemption
import com.parkyfilms.core.model.atCinema
import com.parkyfilms.core.model.clock
import com.parkyfilms.core.model.longDay
import java.time.Instant

/**
 * El código de una recompensa, listo para enseñarlo en el cine.
 *
 * @param pointsUsed si se acaba de canjear, los puntos que costó
 */
@Composable
fun RedemptionScreen(
    code: String,
    pointsUsed: Int?,
    onClose: () -> Unit,
    model: RedemptionViewModel = hiltViewModel<RedemptionViewModel, RedemptionViewModel.Factory> { it.create(code) },
) {
    val redemption by model.redemption.collectAsStateWithLifecycle()
    val now by rememberNow()
    val lifecycle = LocalLifecycleOwner.current
    LaunchedEffect(Unit) { lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { model.follow() } }
    ShowPage(stringResource(R.string.your_reward), onClose) {
        val shown = redemption ?: return@ShowPage
        val active = shown.active(now)
        val expires = longDay(shown.expiresAt.atCinema().toLocalDate())
        if (active) FullBrightness()
        pointsUsed?.takeIf { active }?.let { Text(pluralStringResource(R.plurals.redeemed_with, it, it), Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite }, Brand.Yellow, style = MaterialTheme.typography.titleMedium) }
        TicketPaper(Modifier.widthIn(max = 460.dp), head = {
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                Column(Modifier.weight(1f), Arrangement.spacedBy(6.dp)) {
                    Text(shown.reward.name, style = MaterialTheme.typography.headlineMedium)
                    Text(shown.status(now, expires), style = MaterialTheme.typography.bodyLarge)
                }
                shown.reward.image?.let { AsyncImage(assetUrl(it), null, Modifier.size(104.dp).alpha(if (active) 1f else 0.5f), contentScale = ContentScale.Fit) }
            }
        }) { QrCode(shown.code, shown.code, faded = !active) }
        Text(
            stringResource(if (shown.used) R.string.reward_enjoy else if (active) R.string.reward_show else R.string.reward_expired_help),
            Modifier.semantics { liveRegion = LiveRegionMode.Polite }, textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyLarge,
        )
    }
}

@Composable
private fun Redemption.status(now: Instant, expires: String): String {
    val delivered = usedAt?.atCinema()
    return when {
        delivered != null -> stringResource(R.string.reward_used_at, longDay(delivered.toLocalDate()), clock(delivered.toLocalTime()))
        used -> stringResource(R.string.reward_used)
        active(now) -> stringResource(R.string.valid_until, expires)
        else -> stringResource(R.string.expired_on, expires)
    }
}

@Composable
fun RedemptionsScreen(onBack: () -> Unit, open: (Route) -> Unit, model: RedemptionsViewModel = hiltViewModel()) {
    val codes by model.codes.collectAsStateWithLifecycle()
    val loaded by model.loaded.collectAsStateWithLifecycle()
    val now by rememberNow()
    LifecycleResumeEffect(Unit) { model.refresh(); onPauseOrDispose {} }
    Column(Modifier.fillMaxSize()) {
        ParkyTopBar(stringResource(R.string.my_redemptions), onBack, stringResource(R.string.back))
        val list = codes.orEmpty()
        val failure = (loaded as? Load.Failed)?.failure
        when {
            list.isEmpty() && failure != null -> FailureState(failure, model::refresh)
            list.isEmpty() && loaded == Load.Loading -> Column(Modifier.padding(ParkyTheme.margin).loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(12.dp)) { repeat(3) { Skeleton(Modifier.fillMaxWidth().height(72.dp)) } }
            list.isEmpty() -> MessageState(ParkyIcon.Gift, stringResource(R.string.no_redemptions), stringResource(R.string.no_redemptions_help)) { ParkyButton(stringResource(R.string.see_rewards), onBack) }
            else -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp + WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding())) {
                failure?.let { item { Notice(it.text(), Modifier.padding(ParkyTheme.margin), NoticeKind.Offline) } }
                val (active, past) = list.partition { it.active(now) }
                items(active, key = { it.code }) { item ->
                    RedemptionStub(item, Modifier.padding(horizontal = 14.dp, vertical = 6.dp)) { open(RedemptionView(item.code)) }
                }
                if (past.isNotEmpty()) item { SectionTitle(stringResource(R.string.past_redemptions), Modifier.padding(start = ParkyTheme.margin, end = ParkyTheme.margin, top = 20.dp)) }
                items(past, key = { it.code }) { item ->
                    Column(Modifier.fillMaxWidth().clickable(role = Role.Button) { open(RedemptionView(item.code)) }.padding(horizontal = ParkyTheme.margin)) {
                        Row(Modifier.fillMaxWidth().padding(vertical = 12.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
                            ProductImage(item.reward.image, 56.dp, Modifier.alpha(0.7f))
                            Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
                                Text(item.reward.name, color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleMedium)
                                Text(item.status(now, longDay(item.expiresAt.atCinema().toLocalDate())), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    }
                }
            }
        }
    }
}

@Composable
fun PointsHistoryScreen(onBack: () -> Unit, model: PointsHistoryViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Column(Modifier.fillMaxSize()) {
        ParkyTopBar(stringResource(R.string.points_history), onBack, stringResource(R.string.back))
        val failure = state.failure
        when {
            state.moves.isEmpty() && failure != null -> FailureState(failure, model::more)
            state.moves.isEmpty() && state.loading -> Column(Modifier.padding(ParkyTheme.margin).loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(12.dp)) { repeat(6) { Skeleton(Modifier.fillMaxWidth().height(56.dp)) } }
            state.moves.isEmpty() -> MessageState(ParkyIcon.Receipt, stringResource(R.string.no_moves), stringResource(R.string.no_moves_help))
            else -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp + WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding())) {
                items(state.moves, key = { it.id }) { move ->
                    Column(Modifier.fillMaxWidth().padding(horizontal = ParkyTheme.margin)) {
                        Row(Modifier.fillMaxWidth().padding(vertical = 12.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
                            Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
                                Text(moveText(move.concept), style = MaterialTheme.typography.bodyLarge)
                                Text(longDay(move.date.atCinema().toLocalDate()).replaceFirstChar(Char::titlecase), color = muted, style = MaterialTheme.typography.bodySmall)
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text(if (move.kind.adds) "+${move.points}" else "−${move.points}", color = ParkyTheme.colors.title, style = dataStyle(20.sp))
                                move.balance?.let { Text(stringResource(R.string.balance_after, it), color = muted, style = MaterialTheme.typography.bodySmall) }
                            }
                        }
                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    }
                }
                item {
                    failure?.let { Notice(it.text(), Modifier.padding(ParkyTheme.margin), NoticeKind.Error) }
                    if (state.hasMore) ParkyButton(stringResource(R.string.load_more), model::more, Modifier.fillMaxWidth().padding(ParkyTheme.margin), ButtonKind.Secondary, busy = state.loading)
                }
            }
        }
    }
}
