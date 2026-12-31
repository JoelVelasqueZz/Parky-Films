package com.parkyfilms.app.booking

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.resolve
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.component.PurchaseStub
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.TicketType
import com.parkyfilms.core.model.clock
import com.parkyfilms.core.model.longDay
import com.parkyfilms.core.model.money
import com.parkyfilms.core.model.ticketPrice

@Composable
fun SeatsScreen(showtimeId: String, onBack: () -> Unit, onSignIn: () -> Unit, onReserved: () -> Unit, model: SeatsViewModel = hiltViewModel<SeatsViewModel, SeatsViewModel.Factory> { it.create(showtimeId) }) {
    val state by model.state.collectAsStateWithLifecycle()
    val hold by model.hold.collectAsStateWithLifecycle()
    val seconds by model.secondsLeft.collectAsStateWithLifecycle()
    var leaving by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(state.reserved) { if (state.reserved) { model.moved(); onReserved() } }

    val back = { if (hold != null) leaving = true else onBack() }
    BackHandler(hold != null) { leaving = true }

    val showtime = state.showtime
    val names = state.choices.joinToString(", ") { it.seat.name }
    PurchasePage(showtime?.movieTitle ?: stringResource(R.string.choose_seats), showtime?.poster, back, stub = {
        if (showtime != null && !state.started) {
            val total = money(state.total)
            PurchaseStub(
                printed = names.ifEmpty { stringResource(R.string.choose_seats) },
                detail = stringResource(R.string.place_time, showtime.room, clock(showtime.time)),
                action = stringResource(if (state.choices.isEmpty()) R.string.from_price_short else R.string.reserve),
                amount = if (state.choices.isEmpty()) money(showtime.price) else total,
                description = if (state.choices.isEmpty()) stringResource(R.string.choose_seats) else stringResource(R.string.reserve_description, names, total),
                onClick = { if (model.signedIn) model.reserve() else onSignIn() },
                time = timeLeft(seconds),
                enabled = state.choices.isNotEmpty(),
                busy = state.reserving,
            )
        }
    }) {
        TimeAnnouncer(seconds)
        Column(Modifier.verticalScroll(rememberScrollState()).padding(bottom = 16.dp), Arrangement.spacedBy(14.dp)) {
            when {
                showtime == null && state.failure != null -> FailureState(state.failure!!, model::refresh)
                showtime == null -> Skeleton(Modifier.padding(ParkyTheme.margin).fillMaxWidth().height(320.dp).loadingRegion(stringResource(R.string.loading)))
                state.started -> MessageState(ParkyIcon.Clock, stringResource(R.string.showtime_started), stringResource(R.string.showtime_started_help)) {
                    ParkyButton(stringResource(R.string.see_showtimes), onBack)
                }
                else -> {
                    Text(
                        stringResource(R.string.showtime_summary, longDay(showtime.date).replaceFirstChar(Char::titlecase), clock(showtime.time), showtime.room, formatName(showtime.format, showtime.language)),
                        Modifier.padding(horizontal = ParkyTheme.margin), MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium,
                    )
                    for (promotion in showtime.promotions) Text(
                        stringResource(R.string.showtime_promotion, promotion.name, promotion.summary),
                        Modifier.padding(horizontal = ParkyTheme.margin), MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.titleSmall,
                    )
                    SeatMap(state.rows, state.columns, state.choices.map { it.seat.id }.toSet(), model::toggle)
                    state.message?.let { Notice(it.resolve(), Modifier.padding(horizontal = ParkyTheme.margin), NoticeKind.Attention) }
                    if (state.choices.isNotEmpty()) Choices(state, model::setType)
                    Rules(state)
                }
            }
        }
    }

    if (leaving) AlertDialog(
        onDismissRequest = { leaving = false },
        title = { Text(stringResource(R.string.release_title)) },
        text = { Text(stringResource(R.string.release_text, hold?.seats?.joinToString(", ") { it.name }.orEmpty())) },
        confirmButton = { ParkyTextButton(stringResource(R.string.keep_buying), { leaving = false }) },
        dismissButton = { ParkyTextButton(stringResource(R.string.release_and_leave), { leaving = false; model.release(); onBack() }) },
    )
}

/** Cada asiento con su tipo de entrada, que se cambia al tocarlo */
@Composable
private fun Choices(state: SeatsState, onType: (Int, TicketType) -> Unit) {
    val scheme = MaterialTheme.colorScheme
    Column(Modifier.padding(horizontal = ParkyTheme.margin).fillMaxWidth().clip(MaterialTheme.shapes.medium).background(scheme.surfaceContainer)) {
        state.choices.forEachIndexed { i, choice ->
            var open by remember { mutableStateOf(false) }
            val name = ticketName(choice.type)
            val label = stringResource(R.string.change_ticket, choice.seat.name, name, money(choice.price))
            if (i > 0) HorizontalDivider(Modifier.padding(horizontal = 16.dp), color = scheme.outlineVariant)
            Box {
                Row(
                    Modifier.fillMaxWidth().clickable(role = Role.DropdownList) { open = true }.semantics(mergeDescendants = true) { contentDescription = label }.heightIn(min = 52.dp).padding(horizontal = 16.dp, vertical = 8.dp),
                    Arrangement.spacedBy(12.dp),
                    Alignment.CenterVertically,
                ) {
                    Text(choice.seat.name, Modifier.widthIn(min = 34.dp), style = dataStyle(20.sp))
                    Row(Modifier.weight(1f), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                        Text(name, Modifier.weight(1f, fill = false), style = MaterialTheme.typography.bodyLarge)
                        ParkyIcon(ParkyIcon.Down, Modifier.size(16.dp))
                    }
                    Text(money(choice.price), style = MaterialTheme.typography.bodyLarge.copy(fontFeatureSettings = "tnum"))
                }
                DropdownMenu(open, { open = false }, containerColor = scheme.surfaceContainer) {
                    for (type in state.types) DropdownMenuItem(
                        text = { Text(stringResource(R.string.ticket_with_price, ticketName(type), money(ticketPrice(choice.seat.price, type, state.rates))), style = MaterialTheme.typography.bodyLarge) },
                        onClick = { open = false; onType(choice.seat.id, type) },
                        leadingIcon = { if (type == choice.type) ParkyIcon(ParkyIcon.Check, Modifier.size(20.dp)) },
                    )
                }
            }
        }
    }
}

/** Lo que conviene saber antes de elegir, no al final */
@Composable
private fun Rules(state: SeatsState) {
    val style = MaterialTheme.typography.bodySmall
    val color = MaterialTheme.colorScheme.onSurfaceVariant
    Column(Modifier.padding(horizontal = ParkyTheme.margin), Arrangement.spacedBy(6.dp)) {
        if (state.choices.any { it.type != TicketType.ADULT }) Text(stringResource(R.string.show_id), color = color, style = style)
        if (state.showtime?.adultsOnly == true) Text(stringResource(R.string.adults_only, state.showtime.ageRating.orEmpty()), color = color, style = style)
        Text(stringResource(R.string.cancel_rule, state.rates.cancellationMinutes), color = color, style = style)
        Text(stringResource(R.string.fees_rule), color = color, style = style)
    }
}
