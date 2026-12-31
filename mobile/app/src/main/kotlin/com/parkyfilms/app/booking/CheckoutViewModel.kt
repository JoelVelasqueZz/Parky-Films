package com.parkyfilms.app.booking

import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.common.CinemaClock
import com.parkyfilms.app.common.FormState
import com.parkyfilms.app.common.FormViewModel
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.problems
import com.parkyfilms.app.common.toUiText
import com.parkyfilms.app.common.today
import com.parkyfilms.core.data.account.AccountRepository
import com.parkyfilms.core.data.booking.CartStore
import com.parkyfilms.core.data.booking.HoldStore
import com.parkyfilms.core.data.booking.PaymentFlow
import com.parkyfilms.core.data.booking.PaymentOutcome
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.Account
import com.parkyfilms.core.model.Billing
import com.parkyfilms.core.model.CartLine
import com.parkyfilms.core.model.Customer
import com.parkyfilms.core.model.DocumentType
import com.parkyfilms.core.model.Hold
import com.parkyfilms.core.model.Payment
import com.parkyfilms.core.model.PaymentMethod
import com.parkyfilms.core.model.PaymentRequest
import com.parkyfilms.core.model.Purchase
import com.parkyfilms.core.model.Quote
import com.parkyfilms.core.model.SavedCard
import com.parkyfilms.core.model.TestCard
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.LocalDate
import javax.inject.Inject
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class CheckoutState(
    /** Lo que se va a cobrar, calculado por el servidor */
    val quote: Quote? = null,
    val quoting: Boolean = true,
    val quoteFailure: Failure? = null,
    val empty: Boolean = false,
    val cards: List<TestCard> = emptyList(),
    val card: String = "aprobada",
    /** Las de la cuenta que siguen vigentes */
    val savedCards: List<SavedCard> = emptyList(),
    /** La guardada que se eligió, en vez de [card] */
    val savedCard: Int? = null,
    /** La factura va con los datos de la persona y no a «Consumidor final» */
    val ownBilling: Boolean = false,
    /** Los datos vinieron guardados: basta con mostrarlos */
    val billingSaved: Boolean = false,
    val usePoints: Boolean = false,
    /** Solo para pedidos sin función: con ella, los snacks se retiran ese día */
    val pickupDays: List<LocalDate> = emptyList(),
    val pickup: LocalDate = LocalDate.MIN,
    /** Las cuentas de Google aceptan los términos al comprar por primera vez */
    val needsTerms: Boolean = false,
    val documentType: DocumentType = DocumentType.CEDULA,
    val checking: Boolean = false,
    /** Hay un cobro del que todavía no se sabe el resultado */
    val unconfirmed: Boolean = false,
    val approved: Payment? = null,
) {
    /** Si los puntos cubren todo, no hace falta tarjeta */
    val coveredByPoints: Boolean get() = quote?.total == 0.0
    val billed: Boolean get() = ownBilling || quote?.needsBilling == true
}

private data class Inputs(val usePoints: Boolean = false, val pickup: LocalDate, val round: Int = 0)

@HiltViewModel
class CheckoutViewModel @Inject constructor(
    private val api: ParkyApi,
    private val holds: HoldStore,
    private val cart: CartStore,
    private val flow: PaymentFlow,
    private val accounts: AccountRepository,
    private val session: SessionStore,
    clock: CinemaClock,
) : FormViewModel(
    mapOf(TERMS to "", AGE to "", DOCUMENT to "", BILLING_NAME to session.state.value.user?.name.orEmpty(), ADDRESS to ""),
) {
    private val today = clock.today
    private val inputs = MutableStateFlow(Inputs(pickup = today))
    private val shown = MutableStateFlow(CheckoutState(pickup = today))
    val purchase = shown.asStateFlow()
    val secondsLeft = holds.secondsLeft
    val hold = holds.hold
    val customer get() = session.state.value.user

    init {
        viewModelScope.launch {
            if (flow.isPending()) follow(flow::resume)
            if (shown.value.approved != null) return@launch
            launch { loadAccount() }
            launch { loadCards() }
            cart.ready()
            holds.load()
            combine(holds.hold, cart.lines, inputs, ::Triple).collectLatest { (hold, lines, inputs) ->
                if (!holds.paying && shown.value.approved == null) quote(hold, lines, inputs)
            }
        }
    }

    private suspend fun quote(hold: Hold?, lines: List<CartLine>, inputs: Inputs) {
        val onlySnacks = hold == null && lines.isNotEmpty()
        shown.update {
            it.copy(
                quoting = true, quoteFailure = null, empty = hold == null && lines.isEmpty(), usePoints = inputs.usePoints, pickup = inputs.pickup,
                pickupDays = if (onlySnacks) List(PICKUP_DAYS) { day -> today.plusDays(day.toLong()) } else emptyList(),
            )
        }
        if (shown.value.empty) return
        val wanted = purchaseOf(hold, lines, inputs, points = 0)
        val result = load {
            val plain = api.quote(wanted)
            // El máximo de puntos depende de la compra, así que se pregunta cada vez
            if (inputs.usePoints && plain.points.max > 0) api.quote(wanted.copy(points = plain.points.max)) else plain
        }
        shown.update {
            when (result) {
                is Load.Ready -> it.copy(quote = result.value, quoting = false)
                is Load.Failed -> it.copy(quote = null, quoting = false, quoteFailure = result.failure)
                Load.Loading -> it
            }
        }
    }

    private fun purchaseOf(hold: Hold?, lines: List<CartLine>, inputs: Inputs, points: Int) =
        Purchase(hold?.id, lines, points, inputs.pickup.takeIf { hold == null && it != today })

    private var accountLoaded = false
    private var cardTouched = false
    private var billingTouched = false

    /** Sin estos datos se puede comprar igual: el servidor revisa todo */
    private suspend fun loadAccount() {
        val account = refreshAccount() ?: return
        accountLoaded = true
        // Si tardó en llegar, no cambia lo que la persona ya eligió o escribió
        if (!cardTouched) shown.update { it.copy(savedCard = it.savedCards.firstOrNull()?.id) }
        if (billingTouched || mutable.value[DOCUMENT].isNotEmpty() || mutable.value[ADDRESS].isNotEmpty()) return
        shown.update { it.copy(ownBilling = account.billing != null, billingSaved = account.billing != null, documentType = account.billing?.documentType ?: it.documentType) }
        account.billing?.let { set(DOCUMENT, it.document); set(BILLING_NAME, it.name); set(ADDRESS, it.address.orEmpty()) }
    }

    /** Lo que pudo cambiar en la web, sin tocar lo que la persona ya escribió o eligió */
    private suspend fun refreshAccount(): Account? {
        val account = (load { accounts.account() } as? Load.Ready)?.value ?: return null
        val cards = account.cards.filterNot { it.expired(today) }
        shown.update { it.copy(needsTerms = !account.termsAccepted, savedCards = cards, savedCard = it.savedCard?.takeIf { id -> cards.any { card -> card.id == id } }) }
        return account
    }

    private suspend fun loadCards() {
        (load { api.checkoutOptions() } as? Load.Ready)?.let { result -> shown.update { it.copy(cards = result.value.cards) } }
    }

    fun retry() {
        inputs.update { it.copy(round = it.round + 1) }
        if (shown.value.cards.isEmpty()) viewModelScope.launch { loadCards() }
        if (!accountLoaded) viewModelScope.launch { loadAccount() }
    }

    fun choose(card: String) {
        cardTouched = true
        shown.update { it.copy(card = card, savedCard = null) }
        mutable.update { it.copy(failure = null) }
    }

    fun choose(card: SavedCard) {
        cardTouched = true
        shown.update { it.copy(savedCard = card.id) }
        mutable.update { it.copy(failure = null) }
    }

    fun editBilling() = shown.update { it.copy(billingSaved = false) }.also { billingTouched = true }

    fun bill(own: Boolean) = shown.update { it.copy(ownBilling = own) }.also { billingTouched = true }

    fun usePoints(on: Boolean) = inputs.update { it.copy(usePoints = on) }

    fun pickUpOn(day: LocalDate) = inputs.update { it.copy(pickup = day) }

    fun choose(type: DocumentType) = shown.update { it.copy(documentType = type) }.also { billingTouched = true }

    fun pay() {
        val now = shown.value
        val quote = now.quote ?: return
        if (now.quoting || now.unconfirmed || now.checking || now.approved != null) return
        submit({ check(it, now, quote) }) { form ->
            holds.paying = true
            try {
                if (now.needsTerms) {
                    accounts.acceptTerms()
                    shown.update { it.copy(needsTerms = false) }
                }
                settle(flow.pay(request(form, now, quote)))
            } finally {
                holds.paying = false
            }
        }
    }

    private fun check(form: FormState, now: CheckoutState, quote: Quote): Map<String, UiText> = buildMap {
        if (now.billed) putAll(
            problems(
                DOCUMENT to UiText.Res(R.string.check_document).takeIf { form[DOCUMENT].isBlank() },
                BILLING_NAME to UiText.Res(R.string.check_billing_name).takeIf { form[BILLING_NAME].trim().length < 2 },
            ),
        )
        if (now.needsTerms) putAll(
            problems(TERMS to UiText.Res(R.string.check_terms_purchase).takeIf { form[TERMS].isEmpty() }, AGE to UiText.Res(R.string.check_age).takeIf { form[AGE].isEmpty() }),
        )
    }

    private fun request(form: FormState, now: CheckoutState, quote: Quote): PaymentRequest {
        val hold = holds.hold.value
        val purchase = purchaseOf(hold, cart.lines.value, inputs.value, quote.points.used)
        val user = checkNotNull(session.state.value.user) { "Sin sesión no hay a quién cobrar" }
        return PaymentRequest(
            key = "",
            method = if (now.coveredByPoints) PaymentMethod.POINTS else PaymentMethod.CARD,
            card = now.card.takeUnless { now.coveredByPoints || now.savedCard != null },
            savedCard = now.savedCard.takeUnless { now.coveredByPoints },
            expectedTotal = quote.total,
            customer = Customer(user.name, user.email),
            billing = if (now.billed) Billing(now.documentType, form[DOCUMENT].trim(), form[BILLING_NAME].trim(), form[ADDRESS].trim().ifEmpty { null }) else null,
            holdId = purchase.holdId, products = purchase.products, points = purchase.points, pickup = purchase.pickup,
        )
    }

    /** Pregunta otra vez por el pago que quedó sin confirmar */
    fun checkAgain() { viewModelScope.launch { follow(flow::resume) } }

    private suspend fun follow(ask: suspend () -> PaymentOutcome?) {
        shown.update { it.copy(checking = true) }
        val outcome = ask()
        shown.update { it.copy(checking = false) }
        if (outcome == null) shown.update { it.copy(unconfirmed = false) } else settle(outcome)
    }

    /** Devuelve si la compra terminó */
    private suspend fun settle(outcome: PaymentOutcome): Boolean {
        when (outcome) {
            is PaymentOutcome.Approved -> {
                shown.update { it.copy(approved = outcome.payment, unconfirmed = false) }
                // La pantalla se cierra al ver el pago aprobado, y esto tiene que terminar igual
                withContext(NonCancellable) {
                    cart.clear()
                    holds.forget()
                    flow.finish()
                }
                return true
            }
            PaymentOutcome.Unconfirmed -> shown.update { it.copy(unconfirmed = true) }
            is PaymentOutcome.NotCharged -> {
                shown.update { it.copy(unconfirmed = false) }
                val failure = outcome.failure
                mutable.update {
                    it.copy(failure = if (failure is Failure.Rejected) failure.toUiText() else UiText.Res(if (failure == null) R.string.not_charged else R.string.not_charged_offline), attempt = it.attempt + 1)
                }
                if ((failure as? Failure.Rejected)?.code in ACCOUNT_CHANGED) refreshAccount()
                // La reserva sigue hasta su hora, y el precio pudo cambiar
                holds.paying = false
                holds.load()
                retry()
            }
        }
        return false
    }

    companion object {
        const val TERMS = "aceptaTerminos"
        const val AGE = "mayorDe15"
        const val DOCUMENT = "facturacion.documento"
        const val BILLING_NAME = "facturacion.nombre"
        const val ADDRESS = "facturacion.direccion"
        private const val PICKUP_DAYS = 8
        private val ACCOUNT_CHANGED = setOf("TERMS_REQUIRED", "CARD_NOT_FOUND", "CARD_EXPIRED")
    }
}
