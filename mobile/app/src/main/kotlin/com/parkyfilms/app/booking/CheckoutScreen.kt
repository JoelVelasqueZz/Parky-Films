package com.parkyfilms.app.booking

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Switch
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
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.common.Savings
import com.parkyfilms.app.auth.Check
import com.parkyfilms.app.auth.Field
import com.parkyfilms.app.auth.LegalLinks
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.FormState
import com.parkyfilms.app.common.rememberFormFocus
import com.parkyfilms.app.common.resolve
import com.parkyfilms.app.profile.DocumentTypes
import com.parkyfilms.app.profile.expiry
import com.parkyfilms.app.profile.title
import com.parkyfilms.core.designsystem.component.AmountRow
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyChip
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.component.PurchaseStub
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.model.DocumentType
import com.parkyfilms.core.model.Payment
import com.parkyfilms.core.model.Points
import com.parkyfilms.core.model.Quote
import com.parkyfilms.core.model.QuotedProduct
import com.parkyfilms.core.model.Ticket
import com.parkyfilms.core.model.dayName
import com.parkyfilms.core.model.money

@Composable
fun CheckoutScreen(onBack: () -> Unit, onApproved: (orderId: String, Payment) -> Unit, onLegal: (privacy: Boolean) -> Unit, model: CheckoutViewModel = hiltViewModel()) {
    val state by model.purchase.collectAsStateWithLifecycle()
    val form by model.state.collectAsStateWithLifecycle()
    val hold by model.hold.collectAsStateWithLifecycle()
    val seconds by model.secondsLeft.collectAsStateWithLifecycle()
    LaunchedEffect(state.approved) { state.approved?.let { payment -> payment.orderId?.let { onApproved(it, payment) } } }
    // Mientras se cobra hay que esperar la respuesta: salir no lo cancela
    BackHandler(form.busy) {}

    // El motivo de un pago fallido sale arriba, y lo que falta aceptar, abajo: se lleva la vista hasta allí
    val scroll = rememberScrollState()
    LaunchedEffect(form.attempt) {
        if (form.failure != null) scroll.animateScrollTo(0)
        else if (CheckoutViewModel.TERMS in form.errors || CheckoutViewModel.AGE in form.errors) scroll.animateScrollTo(scroll.maxValue)
    }

    val quote = state.quote
    val seats = hold?.seats?.joinToString(", ") { it.name }
    PurchasePage(stringResource(R.string.pay_title), hold?.showtime?.poster, { if (!form.busy) onBack() }, stub = {
        if (quote != null && !state.unconfirmed && !state.checking) {
            val count = quote.products.sumOf { it.quantity }
            val snacks = if (count > 0) pluralStringResource(R.plurals.snacks, count, count) else null
            val action = stringResource(if (state.coveredByPoints) R.string.confirm_purchase else R.string.pay)
            PurchaseStub(
                printed = seats ?: snacks.orEmpty(),
                detail = when { form.busy -> stringResource(R.string.paying); seats == null -> stringResource(R.string.pick_up_at_bar); snacks != null -> stringResource(R.string.seats_and_snacks, snacks); else -> hold!!.showtime.placeAndTime() },
                action = action,
                amount = money(quote.total),
                description = if (form.busy) stringResource(R.string.paying) else stringResource(R.string.pay_description, action, money(quote.total), listOfNotNull(seats, snacks).joinToString(", ")),
                onClick = model::pay,
                time = if (form.busy) null else timeLeft(seconds),
                busy = form.busy || state.quoting,
            )
        }
    }) {
        TimeAnnouncer(if (form.busy) 0 else seconds)
        Column(Modifier.imePadding().verticalScroll(scroll).padding(horizontal = ParkyTheme.margin).padding(bottom = 20.dp), Arrangement.spacedBy(20.dp)) {
            when {
                state.checking -> MessageState(ParkyIcon.Clock, stringResource(R.string.checking_title), stringResource(R.string.checking_text))
                state.unconfirmed -> MessageState(ParkyIcon.Warning, stringResource(R.string.unconfirmed_title), stringResource(R.string.unconfirmed_text)) {
                    ParkyButton(stringResource(R.string.check_payment), model::checkAgain)
                }
                state.empty -> MessageState(ParkyIcon.Ticket, stringResource(R.string.empty_purchase), stringResource(R.string.empty_purchase_help)) {
                    form.failure?.let { Notice(it.resolve(), kind = NoticeKind.Error) }
                    ParkyButton(stringResource(R.string.back), onBack)
                }
                state.quoteFailure != null -> FailureState(state.quoteFailure!!, model::retry)
                quote == null -> Column(Modifier.loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(16.dp)) { repeat(3) { Skeleton(Modifier.fillMaxWidth().height(110.dp)) } }
                else -> Form(state, form, quote, quote.showtime != null || hold != null, model, onLegal)
            }
        }
    }
}

@Composable
private fun ColumnScope.Form(state: CheckoutState, form: FormState, quote: Quote, withShowtime: Boolean, model: CheckoutViewModel, onLegal: (privacy: Boolean) -> Unit) {
    val focus = rememberFormFocus(form, CheckoutViewModel.DOCUMENT, CheckoutViewModel.BILLING_NAME, CheckoutViewModel.ADDRESS)
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    form.failure?.let { Notice(it.resolve(), kind = NoticeKind.Error) }
    Breakdown(quote)

    if (quote.products.isNotEmpty()) Section(stringResource(R.string.pickup)) {
        if (state.pickupDays.isNotEmpty()) LazyRow(Modifier.selectableGroup(), contentPadding = PaddingValues(vertical = 2.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(state.pickupDays) { day -> ParkyChip(dayName(day, state.pickupDays.first()), day == state.pickup, { model.pickUpOn(day) }) }
        }
        Text(stringResource(if (withShowtime) R.string.pickup_showtime else R.string.pickup_day), color = muted, style = MaterialTheme.typography.bodyMedium)
    }

    if (quote.points.max > 0) Points(state, quote, model::usePoints)

    Section(stringResource(R.string.billing)) {
        if (quote.needsBilling) Text(stringResource(R.string.billing_help), color = muted, style = MaterialTheme.typography.bodyMedium)
        else FlowRow(Modifier.selectableGroup(), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp)) {
            ParkyChip(stringResource(R.string.final_consumer), !state.ownBilling, { model.bill(own = false) })
            ParkyChip(stringResource(R.string.with_my_data), state.ownBilling, { model.bill(own = true) })
        }
        if (!state.billed) return@Section
        if (state.billingSaved && form.errors.isEmpty()) {
            Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(form[CheckoutViewModel.BILLING_NAME], style = MaterialTheme.typography.titleSmall)
                    Text(form[CheckoutViewModel.DOCUMENT], color = muted, style = MaterialTheme.typography.bodyMedium)
                }
                ParkyTextButton(stringResource(R.string.change), model::editBilling)
            }
            return@Section
        }
        DocumentTypes(state.documentType, model::choose)
        model.Field(form, CheckoutViewModel.DOCUMENT, stringResource(R.string.document_number), focus, keyboard = if (state.documentType == DocumentType.PASSPORT) KeyboardType.Text else KeyboardType.Number)
        model.Field(form, CheckoutViewModel.BILLING_NAME, stringResource(R.string.billing_name), focus, capitalization = KeyboardCapitalization.Words)
        model.Field(form, CheckoutViewModel.ADDRESS, stringResource(R.string.address_optional), focus, capitalization = KeyboardCapitalization.Sentences, onDone = {})
        Text(stringResource(R.string.receipt_note), color = muted, style = MaterialTheme.typography.bodySmall)
    }

    Section(stringResource(R.string.payment_method)) {
        if (state.coveredByPoints) Text(stringResource(R.string.covered_by_points), style = MaterialTheme.typography.bodyLarge)
        else {
            Text(stringResource(R.string.test_card_help), color = muted, style = MaterialTheme.typography.bodyMedium)
            Column(Modifier.selectableGroup(), Arrangement.spacedBy(8.dp)) {
                for (card in state.savedCards) Choice(card.title(), card.expiry(), card.id == state.savedCard) { model.choose(card) }
                for (card in state.cards) Choice(card.name, card.description, state.savedCard == null && card.id == state.card) { model.choose(card.id) }
            }
        }
    }

    if (state.needsTerms) Section(stringResource(R.string.before_paying)) {
        Check(stringResource(R.string.accept_terms), form[CheckoutViewModel.TERMS].isNotEmpty(), { model.set(CheckoutViewModel.TERMS, if (it) "1" else "") }, error = form.errors[CheckoutViewModel.TERMS]?.resolve())
        LegalLinks(onLegal)
        Check(stringResource(R.string.declare_age), form[CheckoutViewModel.AGE].isNotEmpty(), { model.set(CheckoutViewModel.AGE, if (it) "1" else "") }, error = form.errors[CheckoutViewModel.AGE]?.resolve())
    } else Column {
        Text(stringResource(R.string.paying_accepts), color = muted, style = MaterialTheme.typography.bodySmall)
        ParkyTextButton(stringResource(R.string.read_terms), { onLegal(false) })
    }
}

@Composable
private fun Section(title: String, content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp)) { SectionTitle(title); content() }

/** Todo lo que compone el total, tal como lo calculó el servidor */
@Composable
private fun Breakdown(quote: Quote) {
    val scheme = MaterialTheme.colorScheme
    Column(Modifier.fillMaxWidth().clip(MaterialTheme.shapes.medium).background(scheme.surfaceContainer).padding(16.dp), Arrangement.spacedBy(10.dp)) {
        quote.showtime?.let {
            Text(it.movieTitle, color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleLarge)
        }
        for (ticket in quote.tickets) AmountRow(stringResource(R.string.ticket_line, ticket.seat, ticketName(ticket.type)), if (ticket.price > 0) money(ticket.price) else stringResource(R.string.free), before = money(ticket.normalPrice).takeIf { ticket.price < ticket.normalPrice })
        for (line in quote.products) AmountRow(line.text(), money(line.subtotal), before = money(line.normalSubtotal).takeIf { line.subtotal < line.normalSubtotal })
        Savings(quote.savings)
        HorizontalDivider(color = scheme.outlineVariant)
        AmountRow(stringResource(R.string.service_fee), money(quote.serviceFee))
        AmountRow(stringResource(R.string.taxes), money(quote.taxes))
        if (quote.points.used > 0) AmountRow(stringResource(R.string.points_used, quote.points.used), stringResource(R.string.minus_price, money(quote.points.discount)))
        AmountRow(stringResource(R.string.total), money(quote.total), strong = true)
        if (quote.points.toEarn > 0) Text(pluralStringResource(R.plurals.points_to_earn, quote.points.toEarn, quote.points.toEarn), color = scheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun QuotedProduct.text(): String {
    val options = (listOfNotNull(size) + extras).joinToString(", ") { it.name }
    val base = stringResource(R.string.product_line, quantity, name)
    return if (options.isEmpty()) base else "$base ($options)"
}

@Composable
private fun Points(state: CheckoutState, quote: Quote, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().toggleable(state.usePoints, role = Role.Switch, onValueChange = onChange).heightIn(min = 56.dp),
        Arrangement.spacedBy(12.dp),
        Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(stringResource(R.string.use_points, quote.points.max), style = MaterialTheme.typography.titleMedium)
            Text(stringResource(R.string.use_points_help, quote.points.available, money(quote.points.maxValue)), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
        }
        Switch(state.usePoints, null)
    }
}

@Composable
private fun Choice(name: String, text: String, selected: Boolean, onSelect: () -> Unit) {
    val scheme = MaterialTheme.colorScheme
    Row(
        Modifier.fillMaxWidth().clip(MaterialTheme.shapes.small)
            .border(if (selected) 2.dp else 1.dp, if (selected) scheme.primary else scheme.outlineVariant, MaterialTheme.shapes.small)
            .selectable(selected, role = Role.RadioButton, onClick = onSelect).heightIn(min = 56.dp).padding(horizontal = 14.dp, vertical = 10.dp),
        Arrangement.spacedBy(12.dp),
        Alignment.CenterVertically,
    ) {
        RadioButton(selected, null)
        Column(Modifier.weight(1f)) {
            Text(name, style = MaterialTheme.typography.titleSmall)
            if (text.isNotBlank()) Text(text, color = scheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
        }
    }
}
