package com.parkyfilms.app.points

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.parkyfilms.app.R
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.assetUrl
import com.parkyfilms.app.common.resolve
import com.parkyfilms.app.common.text
import com.parkyfilms.app.navigation.Login
import com.parkyfilms.app.navigation.PointsHistory
import com.parkyfilms.app.navigation.RedemptionView
import com.parkyfilms.app.navigation.Redemptions
import com.parkyfilms.app.navigation.Register
import com.parkyfilms.app.navigation.Route
import com.parkyfilms.app.tickets.rememberNow
import com.parkyfilms.core.designsystem.component.AmountRow
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.LinkRow
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.component.PurchaseStub
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.Level
import com.parkyfilms.core.model.Redemption
import com.parkyfilms.core.model.Reward
import com.parkyfilms.core.model.atCinema
import com.parkyfilms.core.model.longDay
import com.parkyfilms.core.model.money

/** La pestaña: lo que se tiene, lo que ya se cambió y en qué se puede cambiar */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PointsScreen(open: (Route) -> Unit, padding: PaddingValues, model: PointsViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val signedIn by model.signedIn.collectAsStateWithLifecycle()
    val codes by model.codes.collectAsStateWithLifecycle()
    val now by rememberNow()
    var levels by rememberSaveable { mutableStateOf(false) }
    if (signedIn == null) return
    LifecycleResumeEffect(signedIn) { model.refresh(); onPauseOrDispose {} }
    LaunchedEffect(state.redeemed) { state.redeemed?.let { open(RedemptionView(it, state.chosen?.points)); model.opened() } }
    LazyColumn(Modifier.fillMaxSize().statusBarsPadding(), contentPadding = PaddingValues(bottom = padding.calculateBottomPadding() + 24.dp)) {
        if (signedIn == false) {
            item { Visitor(open) }
            return@LazyColumn
        }
        item { Balance(state, model::refresh) }
        if (state.chosen == null) state.message?.let { item { Notice(it.resolve(), Modifier.padding(horizontal = ParkyTheme.margin, vertical = 8.dp), if (state.unsure) NoticeKind.Attention else NoticeKind.Error) } }
        items(codes.filter { it.active(now) }, key = { it.code }) { RedemptionStub(it, Modifier.padding(horizontal = 14.dp, vertical = 6.dp)) { open(RedemptionView(it.code)) } }
        state.level?.let { level -> item { LevelCard(level) { levels = true } } }
        item { SectionTitle(stringResource(R.string.rewards_title), Modifier.padding(start = ParkyTheme.margin, end = ParkyTheme.margin, top = 24.dp, bottom = 4.dp)) }
        val rewards = state.rewards
        val failure = state.failure
        if (failure != null) item { if (rewards == null) FailureState(failure, model::refresh) else Notice(failure.text(), Modifier.padding(ParkyTheme.margin), NoticeKind.Offline) }
        else if (rewards == null) item {
            Column(Modifier.padding(horizontal = ParkyTheme.margin, vertical = 12.dp).loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(12.dp)) { repeat(3) { Skeleton(Modifier.fillMaxWidth().height(76.dp)) } }
        } else if (rewards.isEmpty()) item { Text(stringResource(R.string.no_rewards), Modifier.padding(horizontal = ParkyTheme.margin, vertical = 12.dp), MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge) }
        items(rewards.orEmpty(), key = { it.id }) { RewardRow(it, state) { model.choose(it) } }
        item {
            LinkRow(stringResource(R.string.my_redemptions), { open(Redemptions) }, Modifier.padding(top = 16.dp), icon = ParkyIcon.Gift)
            LinkRow(stringResource(R.string.points_history), { open(PointsHistory) }, icon = ParkyIcon.Receipt)
        }
    }
    state.chosen?.let { ModalBottomSheet(model::dismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = MaterialTheme.colorScheme.background) { RewardDetail(it, state, model) } }
    if (levels) state.level?.let { ModalBottomSheet({ levels = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = MaterialTheme.colorScheme.background) { Levels(it) } }
}

@Composable
private fun Visitor(open: (Route) -> Unit) {
    Column(Modifier.fillMaxWidth().padding(ParkyTheme.margin), Arrangement.spacedBy(12.dp)) {
        Text(stringResource(R.string.points_visitor_title), Modifier.padding(top = 12.dp).semantics { heading() }, ParkyTheme.colors.title, style = MaterialTheme.typography.headlineMedium)
        Text(stringResource(R.string.points_visitor_text), Modifier.padding(bottom = 8.dp), MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
        ParkyButton(stringResource(R.string.sign_in), { open(Login) }, Modifier.fillMaxWidth())
        ParkyButton(stringResource(R.string.create_account), { open(Register) }, Modifier.fillMaxWidth(), ButtonKind.Secondary)
    }
}

@Composable
private fun Balance(state: PointsState, onRetry: () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(start = ParkyTheme.margin, end = ParkyTheme.margin, top = 20.dp, bottom = 14.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(2.dp)) {
        Text(stringResource(R.string.your_points), Modifier.semantics { heading() }, ParkyTheme.colors.title, style = MaterialTheme.typography.titleMedium)
        val balance = state.balance
        if (balance != null) {
            Text("$balance", color = ParkyTheme.colors.title, style = dataStyle(56.sp))
            Text(stringResource(R.string.points_worth, money(state.worth)), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
        } else if (state.balanceFailure != null) {
            // Si tampoco llegó el catálogo, el fallo y el reintento ya salen abajo
            if (state.failure == null) {
                Text(stringResource(R.string.balance_unavailable), style = MaterialTheme.typography.bodyLarge)
                ParkyTextButton(stringResource(R.string.retry), onRetry, Modifier.offset(x = (-12).dp))
            }
        } else Skeleton(Modifier.padding(top = 8.dp).size(140.dp, 76.dp))
    }
}

/** Un código por usar. Va con muescas: se entrega en el cine */
@Composable
private fun RedemptionStub(redemption: Redemption, modifier: Modifier, onClick: () -> Unit) {
    val until = stringResource(R.string.valid_until, longDay(redemption.expiresAt.atCinema().toLocalDate()))
    PurchaseStub(redemption.reward.name, until, stringResource(R.string.see_code), null, stringResource(R.string.see_code_description, redemption.reward.name, until), onClick, modifier)
}

@Composable
private fun LevelCard(level: Level, onClick: () -> Unit) {
    val scheme = MaterialTheme.colorScheme
    Row(
        Modifier.padding(horizontal = ParkyTheme.margin, vertical = 10.dp).fillMaxWidth().clip(MaterialTheme.shapes.medium).background(scheme.surfaceContainer).clickable(role = Role.Button, onClick = onClick).padding(16.dp),
        Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
            Text(level.name(level.current)?.let { stringResource(R.string.level_name, it) } ?: stringResource(R.string.no_level), color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleMedium)
            Text(level.progress(), color = scheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
            level.gift?.let { Text(stringResource(R.string.birthday_gift_received, it), style = MaterialTheme.typography.bodyMedium) }
        }
        ParkyIcon(ParkyIcon.Next, Modifier.size(20.dp), tint = scheme.onSurfaceVariant)
    }
}

@Composable
private fun Level.progress(): String {
    val visits = pluralStringResource(R.plurals.visits_this_year, visits, visits)
    val next = next ?: return visits
    return stringResource(R.string.two_sentences, visits, pluralStringResource(R.plurals.visits_to_level, next.missing, next.missing, name(next.id) ?: next.id))
}

@Composable
private fun Levels(level: Level) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Column(Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = ParkyTheme.margin).padding(bottom = 20.dp), Arrangement.spacedBy(6.dp)) {
        SectionTitle(stringResource(R.string.levels_title))
        Text(stringResource(R.string.levels_help), color = muted, style = MaterialTheme.typography.bodyMedium)
        for (tier in level.levels) {
            val mine = tier.id == level.current
            Column(Modifier.fillMaxWidth().padding(vertical = 10.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(2.dp)) {
                Text(if (mine) stringResource(R.string.level_yours, tier.name) else tier.name, color = if (mine) ParkyTheme.colors.title else MaterialTheme.colorScheme.onSurface, style = MaterialTheme.typography.titleMedium)
                Text(stringResource(R.string.level_terms, pluralStringResource(R.plurals.visits, tier.from, tier.from), tier.gift), color = muted, style = MaterialTheme.typography.bodyMedium)
            }
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
        }
        Text(level.gift?.let { stringResource(R.string.birthday_gift_received, it) } ?: stringResource(R.string.birthday_help), Modifier.padding(top = 10.dp), style = MaterialTheme.typography.bodyMedium)
    }
}

/** Lo que cuesta o, si no alcanza, lo que falta */
@Composable
private fun PointsState.status(reward: Reward): String = when {
    reward.soldOut -> stringResource(R.string.sold_out)
    balance == null || missing(reward) == 0 -> stringResource(R.string.points_count, reward.points)
    else -> stringResource(R.string.two_sentences, stringResource(R.string.points_count, reward.points), pluralStringResource(R.plurals.points_missing, missing(reward), missing(reward)))
}

@Composable
private fun RewardRow(reward: Reward, state: PointsState, onClick: () -> Unit) {
    val scheme = MaterialTheme.colorScheme
    Column(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(horizontal = ParkyTheme.margin)) {
        Row(Modifier.fillMaxWidth().padding(vertical = 12.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            AsyncImage(assetUrl(reward.image), null, Modifier.size(64.dp), contentScale = ContentScale.Fit)
            Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
                Text(reward.name, color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleMedium)
                Text(state.status(reward), color = scheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                val left = reward.stock
                if (left != null && left in 1..FEW) Text(pluralStringResource(R.plurals.rewards_left, left, left), style = MaterialTheme.typography.labelMedium)
                val balance = state.balance
                if (balance != null && state.missing(reward) > 0 && !reward.soldOut) LinearProgressIndicator(
                    { balance.toFloat() / reward.points }, Modifier.fillMaxWidth().padding(top = 4.dp).clearAndSetSemantics {}, color = scheme.primary, trackColor = scheme.surfaceContainerHigh, drawStopIndicator = {},
                )
            }
            ParkyIcon(ParkyIcon.Next, Modifier.size(20.dp), tint = scheme.onSurfaceVariant)
        }
        HorizontalDivider(color = scheme.outlineVariant.copy(alpha = 0.6f))
    }
}

/** Con cuántas quedan se avisa, como en la web */
private const val FEW = 10

@Composable
private fun RewardDetail(reward: Reward, state: PointsState, model: PointsViewModel) {
    val balance = state.balance
    Column(Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = ParkyTheme.margin).padding(bottom = 20.dp), Arrangement.spacedBy(12.dp)) {
        SectionTitle(reward.name)
        reward.description?.let { Text(it, style = MaterialTheme.typography.bodyLarge) }
        if (balance != null) Column(Modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium).background(MaterialTheme.colorScheme.surfaceContainer).padding(16.dp), Arrangement.spacedBy(10.dp)) {
            AmountRow(stringResource(R.string.points_have), stringResource(R.string.points_count, balance))
            AmountRow(stringResource(R.string.points_cost), stringResource(R.string.points_count, reward.points))
            if (state.missing(reward) == 0) AmountRow(stringResource(R.string.points_after), stringResource(R.string.points_count, balance - reward.points), strong = true)
            else AmountRow(stringResource(R.string.points_need), stringResource(R.string.points_count, state.missing(reward)), strong = true)
        }
        reward.validDays?.let { Text(pluralStringResource(R.plurals.reward_days, it, it), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
        state.message?.let { Notice(it.resolve(), kind = if (state.unsure) NoticeKind.Attention else NoticeKind.Error) }
        val text = when {
            state.unsure -> stringResource(R.string.check_short)
            reward.soldOut -> stringResource(R.string.sold_out)
            else -> pluralStringResource(R.plurals.redeem_for, reward.points, reward.points)
        }
        ParkyButton(text, model::redeem, Modifier.fillMaxWidth(), enabled = state.unsure || balance != null && !reward.soldOut && state.missing(reward) == 0, busy = state.busy, busyLabel = stringResource(R.string.working))
    }
}
