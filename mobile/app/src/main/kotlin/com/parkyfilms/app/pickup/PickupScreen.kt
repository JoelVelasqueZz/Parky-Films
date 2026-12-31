package com.parkyfilms.app.pickup

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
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
import com.parkyfilms.app.R
import com.parkyfilms.app.auth.Field
import com.parkyfilms.app.auth.FormFailure
import com.parkyfilms.app.auth.FormPage
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.FormState
import com.parkyfilms.app.common.rememberFormFocus
import com.parkyfilms.app.common.text
import com.parkyfilms.app.navigation.Snacks
import com.parkyfilms.app.orders.StateText
import com.parkyfilms.app.orders.text
import com.parkyfilms.app.scan.CodeScanner
import com.parkyfilms.app.scan.Scan
import com.parkyfilms.app.scan.ScanViewModel
import com.parkyfilms.app.scan.rememberCodeScanner
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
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

/** En el cine: pedir que preparen los snacks y saber cuándo acercarse */
@Composable
fun PickupScreen(onBack: () -> Unit, scanner: CodeScanner = rememberCodeScanner(), model: PickupViewModel = hiltViewModel(), onSnacks: () -> Unit) {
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
                if (state.waiting) Ask(form, model, scanner)
                else if (orders.any { it.state == BarOrderState.PREPARING }) Notice(stringResource(R.string.pickup_preparing))
                Column { for (order in orders) if (order.state == BarOrderState.READY) ReadyTicket(order) else OrderRow(order) }
            }
        }
    }
}

@Composable
private fun Ask(form: FormState, model: PickupViewModel, scanner: CodeScanner) {
    val focus = rememberFormFocus(form, ScanViewModel.CODE)
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Text(stringResource(R.string.pickup_help), style = MaterialTheme.typography.bodyLarge)
    ParkyButton(stringResource(R.string.scan_bar), { model.scan(scanner) }, Modifier.fillMaxWidth(), busy = form.busy, busyLabel = stringResource(R.string.working), icon = ParkyIcon.Scan)
    Text(stringResource(R.string.or_write_code), Modifier.padding(top = 8.dp), muted, style = MaterialTheme.typography.bodyMedium)
    model.Field(form, ScanViewModel.CODE, stringResource(R.string.bar_code), focus, capitalization = KeyboardCapitalization.Characters, onDone = model::send)
    ParkyButton(stringResource(R.string.prepare_order), model::send, Modifier.fillMaxWidth(), ButtonKind.Secondary, enabled = !form.busy)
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
private fun OrderRow(order: BarOrder) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Column(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}.padding(top = 14.dp), Arrangement.spacedBy(3.dp)) {
        Text(order.products.replace(" × ", " "), color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleMedium)
        Text(stringResource(R.string.order_for_day, order.number, dayInText(order.day, Instant.now().atCinema().toLocalDate())), color = muted, style = MaterialTheme.typography.bodySmall)
        StateText(order.state.text, NoticeKind.Info)
        HorizontalDivider(Modifier.padding(top = 14.dp), color = MaterialTheme.colorScheme.outlineVariant)
    }
}
