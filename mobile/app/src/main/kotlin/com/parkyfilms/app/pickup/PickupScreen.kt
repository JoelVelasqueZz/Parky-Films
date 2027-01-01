package com.parkyfilms.app.pickup

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import com.parkyfilms.app.BuildConfig
import com.parkyfilms.app.R
import com.parkyfilms.app.auth.Field
import com.parkyfilms.app.auth.FormFailure
import com.parkyfilms.app.auth.FormPage
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.FormState
import com.parkyfilms.app.common.rememberFormFocus
import com.parkyfilms.app.common.text
import com.parkyfilms.app.navigation.Snacks
import com.parkyfilms.app.orders.ProductImages
import com.parkyfilms.app.orders.StateText
import com.parkyfilms.app.orders.text
import com.parkyfilms.app.scan.CodeScanner
import com.parkyfilms.app.scan.Scan
import com.parkyfilms.app.scan.ScanViewModel
import com.parkyfilms.app.scan.rememberCodeScanner
import com.parkyfilms.app.tickets.FullBrightness
import com.parkyfilms.app.tickets.QrCode
import com.parkyfilms.app.tickets.TicketPaper
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.TicketShape
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.Brand
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.BarOrder
import com.parkyfilms.core.model.BarOrderState
import com.parkyfilms.core.model.atCinema
import com.parkyfilms.core.model.dayInText
import java.time.Instant

/**
 * En el cine: el QR que lee el personal para preparar los snacks, y cuándo acercarse.
 *
 * @param orderId la compra desde la que se llegó: su QR va primero
 */
@Composable
fun PickupScreen(orderId: String?, onBack: () -> Unit, scanner: CodeScanner = rememberCodeScanner(), model: PickupViewModel = hiltViewModel(), onSnacks: () -> Unit) {
    val state by model.pickup.collectAsStateWithLifecycle()
    val form by model.state.collectAsStateWithLifecycle()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(lifecycle) { lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) { model.follow() } }
    FormPage(stringResource(R.string.pickup_title), onBack) {
        FormFailure(form.failure)
        val orders = state.orders
        val failure = state.failure
        when {
            orders == null && failure != null -> FailureState(failure, model::refresh)
            orders == null -> Column(Modifier.loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(12.dp)) { repeat(2) { Skeleton(Modifier.fillMaxWidth().height(96.dp)) } }
            orders.isEmpty() -> MessageState(ParkyIcon.Snacks, stringResource(R.string.no_bar_orders), stringResource(R.string.no_bar_orders_help)) { ParkyButton(stringResource(R.string.see_snacks), onSnacks) }
            else -> {
                failure?.let { Notice(it.text(), kind = NoticeKind.Offline) }
                var chosen by rememberSaveable { mutableStateOf(orderId) }
                val open = state.due.find { it.orderId == chosen } ?: state.due.firstOrNull()
                for (order in orders) if (order.state == BarOrderState.READY) ReadyTicket(order)
                open?.let { CollectTicket(it) }
                if (open == null && orders.any { it.state == BarOrderState.PREPARING }) Notice(stringResource(R.string.pickup_preparing))
                Column { for (order in orders) if (order.state != BarOrderState.READY && order != open) OrderRow(order, { chosen = order.orderId }.takeIf { order in state.due }) }
                if (state.waiting && !BuildConfig.DEMO) Ask(form, model, scanner)
            }
        }
    }
}

@Composable
private fun Ask(form: FormState, model: PickupViewModel, scanner: CodeScanner) {
    val focus = rememberFormFocus(form, ScanViewModel.CODE)
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    SectionTitle(stringResource(R.string.pickup_yourself), Modifier.padding(top = 16.dp))
    Text(stringResource(R.string.pickup_help), color = muted, style = MaterialTheme.typography.bodyMedium)
    ParkyButton(stringResource(R.string.scan_bar), { model.scan(scanner) }, Modifier.fillMaxWidth(), ButtonKind.Secondary, busy = form.busy, busyLabel = stringResource(R.string.working), icon = ParkyIcon.Scan)
    Text(stringResource(R.string.or_write_code), Modifier.padding(top = 8.dp), muted, style = MaterialTheme.typography.bodyMedium)
    model.Field(form, ScanViewModel.CODE, stringResource(R.string.bar_code), focus, capitalization = KeyboardCapitalization.Characters, onDone = model::send)
    ParkyButton(stringResource(R.string.prepare_order), model::send, Modifier.fillMaxWidth(), ButtonKind.Secondary, enabled = !form.busy)
}

/** El mismo papel que la entrada: es lo que se enseña */
@Composable
private fun CollectTicket(order: BarOrder) {
    val qr = order.qr ?: return
    FullBrightness()
    TicketPaper(Modifier.widthIn(max = 460.dp), head = {
        Text(stringResource(R.string.show_at_bar), style = MaterialTheme.typography.titleLarge)
        Text(order.products.replace(" × ", " "), style = MaterialTheme.typography.bodyLarge)
    }) { QrCode(qr, order.code.orEmpty(), faded = false) }
}

/** Lo que se entrega en el mostrador lleva la forma de la entrada: el número es lo que hay que decir */
@Composable
private fun ReadyTicket(order: BarOrder) = Column(
    Modifier.fillMaxWidth().padding(vertical = 8.dp).clip(TicketShape(16.dp, 9.dp)).background(Brand.Yellow).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }.padding(horizontal = 24.dp, vertical = 18.dp),
    Arrangement.spacedBy(4.dp),
) {
    Text(stringResource(R.string.bar_ready), color = Brand.Ink, style = MaterialTheme.typography.titleLarge)
    Text(order.products.replace(" × ", " "), color = Brand.Ink, style = MaterialTheme.typography.bodyLarge)
    Text(stringResource(R.string.show_at_counter), Modifier.padding(top = 8.dp), Brand.Ink, style = MaterialTheme.typography.labelMedium)
    Text(order.number, Modifier.semantics { contentDescription = order.number.toList().joinToString(" ") }, Brand.Ink, style = dataStyle(32.sp))
}

@Composable
private fun OrderRow(order: BarOrder, onShow: (() -> Unit)?) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Row(Modifier.fillMaxWidth().padding(vertical = 14.dp), Arrangement.spacedBy(14.dp)) {
        ProductImages(order.images)
        Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
            Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(3.dp)) {
                Text(order.products.replace(" × ", " "), color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleMedium)
                Text(stringResource(R.string.order_for_day, order.number, dayInText(order.day, Instant.now().atCinema().toLocalDate())), color = muted, style = MaterialTheme.typography.bodySmall)
                StateText(order.state.text, NoticeKind.Info)
            }
            if (onShow != null) ParkyTextButton(stringResource(R.string.show_its_code), onShow, Modifier.offset(x = (-12).dp))
        }
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
}
