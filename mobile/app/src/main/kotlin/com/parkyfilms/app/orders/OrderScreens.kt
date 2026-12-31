package com.parkyfilms.app.orders

import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PrimaryTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.common.Savings
import com.parkyfilms.app.booking.ticketName
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.assetUrl
import com.parkyfilms.app.common.resolve
import com.parkyfilms.app.common.text
import com.parkyfilms.app.navigation.Snacks
import com.parkyfilms.core.designsystem.component.AmountRow
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.component.ParkyTopBar
import com.parkyfilms.core.designsystem.component.Poster
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.model.BarOrderState
import com.parkyfilms.core.model.Cancellation
import com.parkyfilms.core.model.OrderDetail
import com.parkyfilms.core.model.OrderKind
import com.parkyfilms.core.model.OrderState
import com.parkyfilms.core.model.OrderSummary
import com.parkyfilms.core.model.ScheduleSlot
import com.parkyfilms.core.model.Ticket
import com.parkyfilms.core.model.atCinema
import com.parkyfilms.core.model.clock
import com.parkyfilms.core.model.dayInText
import com.parkyfilms.core.model.dayName
import com.parkyfilms.core.model.longDay
import com.parkyfilms.core.model.money
import com.parkyfilms.core.model.orderNumber
import java.time.Instant
import java.time.LocalDate
import java.util.Locale
import kotlinx.coroutines.flow.first
import retrofit2.create

@Composable
fun HistoryScreen(onBack: () -> Unit, onOrder: (String) -> Unit, onTicket: (String) -> Unit, onStart: (OrderKind) -> Unit, model: HistoryViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    LifecycleResumeEffect(Unit) { model.refresh(); onPauseOrDispose {} }
    Column(Modifier.fillMaxSize()) {
        ParkyTopBar(stringResource(R.string.my_orders), onBack, stringResource(R.string.back))
        PrimaryTabRow(state.kind.ordinal, containerColor = MaterialTheme.colorScheme.background) {
            for ((kind, name) in listOf(OrderKind.TICKETS to R.string.kind_tickets, OrderKind.SNACKS to R.string.kind_snacks)) {
                Tab(state.kind == kind, { model.show(kind) }, text = { Text(stringResource(name), style = MaterialTheme.typography.titleSmall) }, unselectedContentColor = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        val failure = state.failure
        when {
            state.orders.isEmpty() && failure != null -> FailureState(failure, model::more)
            state.orders.isEmpty() && state.loading -> Column(Modifier.padding(ParkyTheme.margin).loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(12.dp)) {
                repeat(4) { Skeleton(Modifier.fillMaxWidth().height(110.dp)) }
            }
            state.orders.isEmpty() -> Empty(state.kind) { onStart(state.kind) }
            else -> {
                // Lo que falta por vivir, arriba; en snacks solo importa lo último
                val (upcoming, past) = state.orders.partition { state.kind == OrderKind.TICKETS && it.upcoming }
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp + WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding())) {
                    if (upcoming.isNotEmpty()) item { SectionTitle(stringResource(R.string.upcoming_section), Modifier.padding(start = ParkyTheme.margin, top = 20.dp, bottom = 4.dp)) }
                    items(upcoming, key = { it.id }) { OrderCard(it, state) { if (it.changePending) onOrder(it.id) else onTicket(it.id) } }
                    if (upcoming.isNotEmpty() && past.isNotEmpty()) item { SectionTitle(stringResource(R.string.past_section), Modifier.padding(start = ParkyTheme.margin, top = 24.dp, bottom = 4.dp)) }
                    if (state.kind == OrderKind.TICKETS) items(past, key = { it.id }) { OrderCard(it, state) { onOrder(it.id) } }
                    // Los snacks se buscan por el día en que se compraron
                    else for ((day, bought) in past.groupBy { it.createdAt.atCinema().toLocalDate() }) {
                        item(key = day.toString()) { SectionTitle(dayName(day, Instant.now().atCinema().toLocalDate()), Modifier.padding(start = ParkyTheme.margin, top = 20.dp, bottom = 4.dp)) }
                        items(bought, key = { it.id }) { OrderCard(it, state) { onOrder(it.id) } }
                    }
                    item {
                        failure?.let { Notice(it.text(), Modifier.padding(ParkyTheme.margin), NoticeKind.Error) }
                        if (state.hasMore) ParkyButton(stringResource(R.string.load_more), model::more, Modifier.fillMaxWidth().padding(ParkyTheme.margin), ButtonKind.Secondary, busy = state.loading)
                    }
                }
            }
        }
    }
}

@Composable
private fun Empty(kind: OrderKind, onStart: () -> Unit) {
    val tickets = kind == OrderKind.TICKETS
    MessageState(
        if (tickets) ParkyIcon.Ticket else ParkyIcon.Snacks,
        stringResource(if (tickets) R.string.no_orders_tickets else R.string.no_orders_snacks),
        stringResource(if (tickets) R.string.no_orders_tickets_help else R.string.no_orders_snacks_help),
    ) { ParkyButton(stringResource(if (tickets) R.string.see_billboard else R.string.see_snacks), onStart) }
}

@Composable
private fun OrderCard(order: OrderSummary, history: HistoryState, onClick: () -> Unit) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val small = MaterialTheme.typography.bodySmall
    val snacks = history.kind == OrderKind.SNACKS
    Column(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).semantics(mergeDescendants = true) {}.padding(horizontal = ParkyTheme.margin)) {
        Row(Modifier.fillMaxWidth().padding(vertical = 14.dp), Arrangement.spacedBy(14.dp)) {
            if (snacks) ProductImages(order.images) else Poster(assetUrl(order.poster), Modifier.width(64.dp))
            Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
                val title = if (snacks) order.products else order.movieTitle
                Text(title.orEmpty().replace(" × ", " "), color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleMedium)
                val date = order.date
                val time = order.time
                if (!snacks && date != null && time != null) Text(stringResource(R.string.day_time_room, longDay(date).replaceFirstChar(Char::titlecase), clock(time), order.room.orEmpty()), color = muted, style = small)
                else if (!snacks) Text(order.createdAt.day(), color = muted, style = small)
                Text(money(order.total), color = muted, style = small)
                if (order.changePending) StateText(R.string.showtime_moved, NoticeKind.Attention)
                val bar = history.barStates[order.id].takeIf { snacks && order.state == OrderState.COMPLETED }
                when {
                    bar != null -> StateText(bar.text, if (bar == BarOrderState.READY) NoticeKind.Attention else NoticeKind.Info)
                    order.state != OrderState.COMPLETED -> StateText(order.state.text, NoticeKind.Error)
                }
            }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
    }
}

/** Una etiqueta de estado. El texto lo dice todo; el color ayuda a encontrarla */
@Composable
fun StateText(text: Int, kind: NoticeKind) {
    val scheme = MaterialTheme.colorScheme
    val (container, content) = when (kind) {
        NoticeKind.Error -> scheme.errorContainer to scheme.onErrorContainer
        NoticeKind.Attention -> ParkyTheme.colors.fewStub to ParkyTheme.colors.onFewStub
        else -> ParkyTheme.colors.stub to ParkyTheme.colors.onStub
    }
    Text(stringResource(text), Modifier.padding(top = 4.dp).clip(MaterialTheme.shapes.extraSmall).background(container).padding(horizontal = 8.dp, vertical = 3.dp), content, style = MaterialTheme.typography.labelMedium)
}

private val OrderState.text: Int
    get() = when (this) {
        OrderState.COMPLETED -> R.string.state_completed
        OrderState.PENDING -> R.string.state_pending
        OrderState.CANCELLED -> R.string.state_cancelled
        OrderState.REFUNDED -> R.string.state_refunded
    }

val BarOrderState.text: Int
    get() = when (this) {
        BarOrderState.PAID -> R.string.bar_paid
        BarOrderState.PREPARING -> R.string.bar_preparing
        BarOrderState.READY -> R.string.bar_ready
        BarOrderState.DELIVERED -> R.string.bar_delivered
        BarOrderState.NOT_COLLECTED -> R.string.bar_not_collected
        BarOrderState.CANCELLED -> R.string.bar_cancelled
    }

/** Los que todavía no terminan */
val ACTIVE = setOf(BarOrderState.PAID, BarOrderState.PREPARING, BarOrderState.READY)

private fun Instant.day(): String = longDay(atCinema().toLocalDate()).replaceFirstChar(Char::titlecase)

private fun LocalDate.name(): String = longDay(this).replaceFirstChar(Char::titlecase)

/**
 * Una compra completa: qué se pagó, en qué va y qué se puede hacer con ella.
 *
 * @param pointsEarned si se acaba de pagar, los puntos que dejó
 * @param receiptTo y el correo al que va el comprobante
 */
@Composable
fun OrderScreen(orderId: String, pointsEarned: Int?, receiptTo: String?, onBack: () -> Unit, onPickup: () -> Unit, onTicket: () -> Unit) {
    val model = hiltViewModel<OrderViewModel, OrderViewModel.Factory> { it.create(orderId) }
    val state by model.state.collectAsStateWithLifecycle()
    val scroll = rememberScrollState()
    LaunchedEffect(state.message) { if (state.message != null) scroll.animateScrollTo(0) }
    Column(Modifier.fillMaxSize()) {
        ParkyTopBar(stringResource(R.string.order_title), onBack, stringResource(R.string.back))
        Column(Modifier.weight(1f).verticalScroll(scroll).navigationBarsPadding().padding(horizontal = ParkyTheme.margin).padding(bottom = 24.dp), Arrangement.spacedBy(18.dp)) {
            val order = state.order
            state.message?.let { Notice(it.resolve(), kind = if (state.done) NoticeKind.Info else NoticeKind.Error) }
            when {
                order != null -> {
                    pointsEarned?.let { Notice(if (it > 0) pluralStringResource(R.plurals.points_earned, it, it) else stringResource(R.string.purchase_ready)) }
                    receiptTo?.let { Text(stringResource(R.string.receipt_to, it), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
                    Order(order, state, model, onPickup, onTicket)
                }
                state.failure != null -> FailureState(state.failure!!, model::refresh)
                else -> Column(Modifier.loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(14.dp)) { repeat(3) { Skeleton(Modifier.fillMaxWidth().height(120.dp)) } }
            }
        }
    }
    state.preview?.let { CancelDialog(it, state, model) }
}

@Composable
private fun Order(order: OrderDetail, state: OrderUi, model: OrderViewModel, onPickup: () -> Unit, onTicket: () -> Unit) {
    val hasTicket by model.hasTicket.collectAsStateWithLifecycle()
    val scheme = MaterialTheme.colorScheme
    val muted = scheme.onSurfaceVariant
    val change = order.change
    if (order.state != OrderState.COMPLETED) Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        StateText(if (order.cancelledByCinema) R.string.cancelled_by_cinema else order.state.text, NoticeKind.Error)
        order.refund?.takeIf { it > 0 }?.let { Text(stringResource(if (order.refundState == "pendiente") R.string.refund_pending else R.string.refund_done, money(it)), style = MaterialTheme.typography.bodyLarge) }
    } else if (change != null && change.answer == null) Notice(stringResource(R.string.change_help), kind = NoticeKind.Attention, title = stringResource(R.string.showtime_moved)) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(stringResource(R.string.change_before, change.before.text()), style = MaterialTheme.typography.bodyMedium)
            Text(stringResource(R.string.change_after, change.after.text()), style = MaterialTheme.typography.titleSmall)
            change.reason?.let { Text(stringResource(R.string.change_reason, it), style = MaterialTheme.typography.bodyMedium) }
            ParkyButton(stringResource(R.string.change_accept), model::acceptChange, Modifier.fillMaxWidth().padding(top = 8.dp), busy = state.busy)
            ParkyButton(stringResource(R.string.change_refund), model::askToRefundChange, Modifier.fillMaxWidth(), ButtonKind.Secondary, enabled = !state.busy)
        }
    }

    order.tickets.firstOrNull()?.let { first ->
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            Poster(assetUrl(first.poster), Modifier.width(88.dp))
            Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
                SectionTitle(first.movieTitle)
                val date = first.date
                val time = first.time
                if (date != null && time != null) Text(stringResource(R.string.day_time_room, date.name(), clock(time), first.room.orEmpty()), color = muted, style = MaterialTheme.typography.bodyMedium)
            }
        }
        if (order.state == OrderState.COMPLETED && hasTicket) ParkyButton(stringResource(R.string.open_ticket), onTicket, Modifier.fillMaxWidth())
    }

    order.barOrder?.takeIf { order.state == OrderState.COMPLETED }?.let { bar ->
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            SectionTitle(stringResource(R.string.pickup))
            for (item in order.products) Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
                ProductImages(listOfNotNull(item.image))
                Text(stringResource(R.string.product_line, item.quantity, item.name), Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
            }
            Text(bar.day.name(), style = MaterialTheme.typography.bodyLarge)
            StateText(bar.state.text, if (bar.state == BarOrderState.READY) NoticeKind.Attention else NoticeKind.Info)
            if (bar.state == BarOrderState.PAID) Text(stringResource(R.string.pickup_day), color = muted, style = MaterialTheme.typography.bodyMedium)
            if (bar.state in ACTIVE) ParkyButton(stringResource(R.string.pickup_title), onPickup, Modifier.fillMaxWidth(), ButtonKind.Secondary)
        }
    }

    Column(Modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium).background(scheme.surfaceContainer).padding(16.dp), Arrangement.spacedBy(10.dp)) {
        for (item in order.tickets) AmountRow(stringResource(R.string.ticket_line, item.seats.joinToString(", "), ticketName(item.type)), money(item.subtotal))
        for (item in order.products) {
            val options = (listOfNotNull(item.size) + item.extras.orEmpty()).joinToString(", ") { it.name }
            AmountRow(stringResource(R.string.product_line, item.quantity, item.name) + if (options.isEmpty()) "" else " ($options)", money(item.subtotal))
        }
        Savings(order.savings)
        HorizontalDivider(color = scheme.outlineVariant)
        AmountRow(stringResource(R.string.service_fee), money(order.serviceFee))
        AmountRow(stringResource(R.string.taxes), money(order.taxes))
        if (order.pointsUsed > 0) AmountRow(stringResource(R.string.points_used, order.pointsUsed), stringResource(R.string.minus_price, money(order.pointsDiscount)))
        AmountRow(stringResource(R.string.total), money(order.total), strong = true)
    }
    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
        val small = MaterialTheme.typography.bodySmall
        Text(stringResource(R.string.order_number, orderNumber(order.id)), color = muted, style = small)
        Text(stringResource(R.string.day_at, order.createdAt.day(), clock(order.createdAt.atCinema().toLocalTime())), color = muted, style = small)
        Text(stringResource(R.string.paid_with, order.method.replaceFirstChar { it.lowercase(Locale.ROOT) }), color = muted, style = small)
        Text(stringResource(R.string.receipt_note), color = muted, style = small)
    }
    val policy = state.policy
    if (policy?.allowed == true && change.let { it == null || it.answer != null }) {
        policy.deadline?.atCinema()?.let { Text(stringResource(R.string.cancel_until, dayInText(it.toLocalDate(), Instant.now().atCinema().toLocalDate()), clock(it.toLocalTime())), color = muted, style = MaterialTheme.typography.bodyMedium) }
        ParkyButton(stringResource(R.string.cancel_order), model::askToCancel, Modifier.fillMaxWidth(), ButtonKind.Danger, busy = state.busy)
    }
}

@Composable
private fun ScheduleSlot.text(): String = stringResource(R.string.day_time_room, longDay(date), clock(time), room)

/** Todo lo que pasa al cancelar, antes de que pase */
@Composable
private fun CancelDialog(terms: Cancellation, state: OrderUi, model: OrderViewModel) {
    AlertDialog(
        onDismissRequest = { if (!state.busy) model.dismiss() },
        title = { Text(stringResource(if (state.refundsChange) R.string.refund_title else R.string.cancel_title)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), Arrangement.spacedBy(8.dp)) {
                if (terms.refund > 0) Text(stringResource(R.string.cancel_refund, money(terms.refund)), style = MaterialTheme.typography.titleMedium)
                if (terms.pointsReturned > 0) Text(pluralStringResource(R.plurals.cancel_points_back, terms.pointsReturned, terms.pointsReturned))
                if (terms.pointsRemoved > 0) Text(pluralStringResource(R.plurals.cancel_points_lost, terms.pointsRemoved, terms.pointsRemoved))
                if (terms.pointsMissing > 0) Text(stringResource(R.string.cancel_points_missing, terms.pointsMissing, money(terms.missingValue)))
                if (state.order?.tickets?.isNotEmpty() == true) Text(stringResource(R.string.cancel_seats))
            }
        },
        confirmButton = { ParkyTextButton(stringResource(if (state.refundsChange) R.string.change_refund else R.string.cancel_order), model::cancel, enabled = !state.busy) },
        dismissButton = { ParkyTextButton(stringResource(R.string.cancel_keep), model::dismiss, enabled = !state.busy) },
    )
}
