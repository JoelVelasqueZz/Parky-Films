package com.parkyfilms.app.profile

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.AlertDialog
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
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.auth.Field
import com.parkyfilms.app.auth.FormFailure
import com.parkyfilms.app.auth.FormPage
import com.parkyfilms.app.common.CinemaClock
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.FormViewModel
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.problems
import com.parkyfilms.app.common.rememberFormFocus
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyChip
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.model.Billing
import com.parkyfilms.core.model.BillingUpdate
import com.parkyfilms.core.model.DocumentType
import com.parkyfilms.core.model.NewCard
import com.parkyfilms.core.model.SavedCard
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.YearMonth
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Las marcas que acepta el servidor */
private val CARD_BRANDS = listOf("Visa", "Mastercard", "American Express", "Diners Club")

private val EXPIRY = Regex("""(0?[1-9]|1[0-2])/(\d{2}|20\d{2})|(0[1-9]|1[0-2])(\d{2})""")

/** Mes y año de «08/29» o «0829», o `null` si no existe */
fun parseExpiry(text: String): Pair<Int, Int>? {
    val (month, year, plainMonth, plainYear) = EXPIRY.matchEntire(text.filterNot(Char::isWhitespace))?.destructured ?: return null
    return (month + plainMonth).toInt() to (year + plainYear).toInt() % 100 + 2000
}

@Composable
fun SavedCard.title(): String = stringResource(R.string.card_title, brand, last4)

@Composable
fun SavedCard.expiry(): String = stringResource(R.string.card_expiry, "%02d/%d".format(month, year))

@HiltViewModel
class CardsViewModel @Inject constructor(private val api: ParkyApi, private val clock: CinemaClock) : FormViewModel(mapOf(LAST_FOUR to "", EXPIRES to "")) {
    private val saved = MutableStateFlow<Load<List<SavedCard>>>(Load.Loading)
    val cards = saved.asStateFlow()

    private val chosen = MutableStateFlow(CARD_BRANDS.first())
    val brand = chosen.asStateFlow()

    init { refresh() }

    fun refresh() { viewModelScope.launch { reload() } }

    private suspend fun reload() {
        val result = load { api.account().cards }
        // Lo que ya se veía no se pierde por un corte
        if (result is Load.Ready || saved.value !is Load.Ready) saved.value = result
    }

    fun choose(brand: String) { chosen.value = brand }

    fun add() = submit({
        val expiry = parseExpiry(it[EXPIRES])
        problems(
            LAST_FOUR to UiText.Res(R.string.check_last_four).takeIf { _ -> !Regex("""\d{4}""").matches(it[LAST_FOUR]) },
            EXPIRES to when {
                expiry == null -> UiText.Res(R.string.check_expiry)
                YearMonth.of(expiry.second, expiry.first) < YearMonth.from(clock.now()) -> UiText.Res(R.string.check_card_expired)
                else -> null
            },
        )
    }) {
        val (month, year) = parseExpiry(it[EXPIRES])!!
        api.addCard(NewCard(chosen.value, it[LAST_FOUR], month, year))
        set(LAST_FOUR, ""); set(EXPIRES, "")
        reload()
        true
    }

    fun remove(card: SavedCard) = submit({ emptyMap() }) {
        try { api.removeCard(card.id) } finally { reload() }
        false
    }

    companion object {
        const val LAST_FOUR = "ultimos4"
        /** Con este nombre llega el error de una tarjeta vencida */
        const val EXPIRES = "anio"
    }
}

data class BillingState(
    val documentType: DocumentType = DocumentType.CEDULA,
    /** Hay datos guardados: sin ellos las facturas van a «Consumidor final» */
    val saved: Boolean = false,
    val loaded: Load<Unit> = Load.Loading,
)

@HiltViewModel
class BillingViewModel @Inject constructor(private val api: ParkyApi, private val session: SessionStore) : FormViewModel(mapOf(DOCUMENT to "", NAME to "", ADDRESS to "")) {
    private val shown = MutableStateFlow(BillingState())
    val billing = shown.asStateFlow()

    init { refresh() }

    fun refresh() {
        viewModelScope.launch {
            when (val result = load { api.account().billing }) {
                is Load.Ready -> { fill(result.value); shown.update { it.copy(loaded = Load.Ready(Unit)) } }
                is Load.Failed -> shown.update { it.copy(loaded = result) }
                Load.Loading -> Unit
            }
        }
    }

    private fun fill(billing: Billing?) {
        shown.update { it.copy(documentType = billing?.documentType ?: DocumentType.CEDULA, saved = billing != null) }
        val name = billing?.name ?: (session.state.value as? SessionState.SignedIn)?.user?.name.orEmpty()
        mutable.update { it.copy(values = mapOf(DOCUMENT to billing?.document.orEmpty(), NAME to name, ADDRESS to billing?.address.orEmpty())) }
    }

    fun choose(type: DocumentType) = shown.update { it.copy(documentType = type) }

    fun save() = submit({
        problems(
            DOCUMENT to UiText.Res(R.string.check_document).takeIf { _ -> it[DOCUMENT].isBlank() },
            NAME to UiText.Res(R.string.check_billing_name).takeIf { _ -> it[NAME].trim().length < 2 },
        )
    }) {
        api.saveBilling(BillingUpdate(shown.value.documentType, it[DOCUMENT].trim(), it[NAME].trim(), it[ADDRESS].trim().ifEmpty { null }))
        shown.update { now -> now.copy(saved = true) }
        true
    }

    fun clear() = submit({ emptyMap() }) {
        api.saveBilling(BillingUpdate())
        fill(null)
        false
    }

    companion object {
        const val DOCUMENT = "documento"
        const val NAME = "nombre"
        const val ADDRESS = "direccion"
    }
}

@Composable
fun PaymentDataScreen(onBack: () -> Unit, cards: CardsViewModel = hiltViewModel(), billing: BillingViewModel = hiltViewModel()) = FormPage(stringResource(R.string.payment_data), onBack) {
    val saved by cards.cards.collectAsStateWithLifecycle()
    val billed by billing.billing.collectAsStateWithLifecycle()
    val failure = (saved as? Load.Failed)?.failure ?: (billed.loaded as? Load.Failed)?.failure
    when {
        failure != null -> FailureState(failure, { cards.refresh(); billing.refresh() })
        saved is Load.Loading || billed.loaded is Load.Loading -> Column(Modifier.loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(16.dp)) { repeat(5) { Skeleton(Modifier.fillMaxWidth().height(56.dp)) } }
        else -> {
            Cards(cards, (saved as Load.Ready).value)
            BillingForm(billing, billed)
        }
    }
}

@Composable
private fun ColumnScope.Cards(model: CardsViewModel, cards: List<SavedCard>) {
    val state by model.state.collectAsStateWithLifecycle()
    val brand by model.brand.collectAsStateWithLifecycle()
    var adding by rememberSaveable { mutableStateOf(false) }
    var removing by remember { mutableStateOf<SavedCard?>(null) }
    LaunchedEffect(state.done) { if (state.done) adding = false }
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    SectionTitle(stringResource(R.string.test_cards))
    FormFailure(state.failure)
    if (cards.isEmpty()) Text(stringResource(R.string.no_cards), color = muted, style = MaterialTheme.typography.bodyLarge)
    for (card in cards) Row(Modifier.fillMaxWidth().heightIn(min = 56.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        val title = card.title()
        val remove = stringResource(R.string.remove_card, title)
        ParkyIcon(ParkyIcon.Card, tint = muted)
        Column(Modifier.weight(1f).semantics(mergeDescendants = true) {}) {
            Text(title, color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleSmall)
            Text(card.expiry(), color = muted, style = MaterialTheme.typography.bodySmall)
        }
        ParkyTextButton(stringResource(R.string.remove), { removing = card }, Modifier.semantics { contentDescription = remove }, enabled = !state.busy)
    }
    if (!adding) ParkyButton(stringResource(R.string.add_card), { adding = true }, Modifier.fillMaxWidth(), ButtonKind.Secondary, icon = ParkyIcon.Plus)
    else {
        val focus = rememberFormFocus(state, CardsViewModel.LAST_FOUR, CardsViewModel.EXPIRES)
        Text(stringResource(R.string.cards_help), color = muted, style = MaterialTheme.typography.bodyMedium)
        FlowRow(Modifier.selectableGroup(), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp)) {
            for (name in CARD_BRANDS) ParkyChip(name, name == brand, { model.choose(name) })
        }
        model.Field(state, CardsViewModel.LAST_FOUR, stringResource(R.string.last_four), focus, keyboard = KeyboardType.Number, maxLength = 4)
        model.Field(state, CardsViewModel.EXPIRES, stringResource(R.string.expiry), focus, help = stringResource(R.string.expiry_help), keyboard = KeyboardType.Number, maxLength = 7, onDone = model::add)
        ParkyButton(stringResource(R.string.save_card), model::add, Modifier.fillMaxWidth(), busy = state.busy, busyLabel = stringResource(R.string.working))
        ParkyTextButton(stringResource(R.string.cancel), { adding = false }, Modifier.align(Alignment.CenterHorizontally))
    }
    removing?.let { card ->
        AlertDialog(
            onDismissRequest = { removing = null },
            title = { Text(stringResource(R.string.remove_card_title)) },
            text = { Text(card.title()) },
            confirmButton = { ParkyTextButton(stringResource(R.string.remove), { removing = null; model.remove(card) }) },
            dismissButton = { ParkyTextButton(stringResource(R.string.cancel), { removing = null }) },
        )
    }
}

@Composable
private fun ColumnScope.BillingForm(model: BillingViewModel, billed: BillingState) {
    val state by model.state.collectAsStateWithLifecycle()
    val focus = rememberFormFocus(state, BillingViewModel.DOCUMENT, BillingViewModel.NAME, BillingViewModel.ADDRESS)
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    SectionTitle(stringResource(R.string.billing_title), Modifier.padding(top = 20.dp))
    Text(stringResource(if (billed.saved) R.string.billing_saved_help else R.string.billing_none_help), color = muted, style = MaterialTheme.typography.bodyMedium)
    FormFailure(state.failure)
    DocumentTypes(billed.documentType, model::choose)
    model.Field(state, BillingViewModel.DOCUMENT, stringResource(R.string.document_number), focus, keyboard = if (billed.documentType == DocumentType.PASSPORT) KeyboardType.Text else KeyboardType.Number)
    model.Field(state, BillingViewModel.NAME, stringResource(R.string.billing_name), focus, capitalization = KeyboardCapitalization.Words)
    model.Field(state, BillingViewModel.ADDRESS, stringResource(R.string.address_optional), focus, capitalization = KeyboardCapitalization.Sentences, onDone = model::save)
    if (state.done) Notice(stringResource(R.string.saved))
    ParkyButton(stringResource(R.string.save_billing), model::save, Modifier.fillMaxWidth(), busy = state.busy, busyLabel = stringResource(R.string.working))
    if (billed.saved) ParkyTextButton(stringResource(R.string.use_final_consumer), model::clear, Modifier.align(Alignment.CenterHorizontally), enabled = !state.busy)
    Text(stringResource(R.string.receipt_note), color = muted, style = MaterialTheme.typography.bodySmall)
}
