package com.parkyfilms.app

import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.booking.CheckoutViewModel
import com.parkyfilms.app.booking.SeatsViewModel
import com.parkyfilms.app.common.CinemaClock
import com.parkyfilms.app.common.UiText
import com.parkyfilms.core.data.account.AccountRepository
import com.parkyfilms.core.data.booking.CartStore
import com.parkyfilms.core.data.booking.HoldStore
import com.parkyfilms.core.data.booking.PaymentFlow
import com.parkyfilms.core.data.catalog.CatalogRepository
import com.parkyfilms.core.data.info.InfoRepository
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.orders.TicketsRepository
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.*
import java.io.IOException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
abstract class BookingTest {
    @get:Rule val main = MainDispatcherRule()
    protected val api = BookingApi()
    protected val session = testSession()
    protected val documents = FakeDocuments()
    protected val scope = CoroutineScope(SupervisorJob() + UnconfinedTestDispatcher(main.dispatcher.scheduler))
    protected val holds by lazy { HoldStore(api, session, flow, { main.dispatcher.scheduler.currentTime }, scope) }
    protected val cart by lazy { CartStore(documents, session, scope) }
    protected val flow by lazy { PaymentFlow(api, documents, session, scope) }

    protected fun approve() { api.payAnswers += { Payment("k", PaymentState.APPROVED, 11.0, orderId = "o1", pointsEarned = 11) } }

    @Before fun signIn() = runTest { session.signIn(ANA, "token") }
}

class SeatsTest : BookingTest() {
    private fun seats() = SeatsViewModel("a", api, holds, CatalogRepository(api, documents), session)
    private fun SeatsViewModel.pick(vararg ids: Int) = ids.forEach { id -> toggle(state.value.rows.flatMap { it.seats }.first { it.id == id }) }
    private val SeatsViewModel.names get() = state.value.choices.map { it.seat.name }

    @Test fun `los asientos quedan en el orden en que se eligen y se quitan al tocarlos otra vez`() = runTest {
        val model = seats().apply { pick(3, 7, 1); pick(7) }
        assertEquals(listOf("A3", "A1"), model.names)
        assertEquals(11.0, model.state.value.total, 0.001)
    }

    @Test fun `no deja elegir más asientos de los permitidos`() = runTest {
        val model = seats().apply { pick(*(1..11).toList().toIntArray()) }
        assertEquals(10, model.names.size)
        assertEquals(UiText.Res(R.string.max_seats, 10), model.state.value.message)
    }

    @Test fun `el tipo de entrada cambia el precio`() = runTest {
        val model = seats().apply { pick(1, 7); setType(1, TicketType.CHILD); setType(7, TicketType.SENIOR) }
        assertEquals(listOf(4.13, 4.13), model.state.value.choices.map { it.price })
    }

    @Test fun `una película para mayores no ofrece entrada de niño`() = runTest {
        assertTrue(TicketType.CHILD in seats().state.value.types)
        api.rating = "15+"
        assertFalse(TicketType.CHILD in seats().state.value.types)
    }

    @Test fun `si ya había asientos apartados de esta función, parte de ellos`() = runTest {
        api.current = hold(seats = listOf(2, 3))
        assertEquals(listOf("A2", "A3"), seats().names)
        api.current = hold(showtimeId = "otra", seats = listOf(2, 3))
        holds.load()
        assertEquals(emptyList<String>(), seats().names)
    }

    @Test fun `si alguien se adelanta, actualiza la sala y conserva los que siguen libres`() = runTest {
        val model = seats().apply { pick(1, 2) }
        api.taken = setOf(2)
        api.reserveFailure = ApiException(409, "SEATS_TAKEN", "Otra persona se adelantó con A2")
        model.reserve()
        assertEquals(listOf("A1"), model.names)
        assertEquals(UiText.Plain("Otra persona se adelantó con A2"), model.state.value.message)
        assertFalse(model.state.value.reserved)
    }

    @Test fun `dos toques en reservar apartan una sola vez`() = runTest {
        api.gate = CompletableDeferred()
        val model = seats().apply { pick(1); reserve(); reserve() }
        assertTrue(model.state.value.reserving)
        api.gate!!.complete(Unit)
        assertEquals(1, api.reserved.size)
        assertTrue(model.state.value.reserved)
        assertEquals("h1", holds.hold.value?.id)
    }

    @Test fun `soltar los asientos llega al servidor aunque la pantalla ya se cerró`() = runTest {
        api.current = hold()
        val model = seats()
        api.gate = CompletableDeferred()
        model.release(); model.viewModelScope.cancel()
        api.gate!!.complete(Unit)
        assertEquals(listOf("h1"), api.released)
    }

    @Test fun `una función que ya empezó no se puede comprar`() = runTest {
        api.started = true
        val model = seats()
        assertTrue(model.state.value.started)
        assertTrue(model.state.value.rows.isEmpty())
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class CheckoutTest : BookingTest() {
    private fun checkout() = CheckoutViewModel(api, holds, cart, flow, AccountRepository(api, InfoRepository(api, documents)), session, CinemaClock { TODAY.atTime(12, 0) })

    @Before fun reserve() { api.current = hold() }

    @Test fun `paga lo que el servidor calculó y termina con la compra vacía`() = runTest {
        cart.add(CartLine(1, 2)); approve()
        val model = checkout()
        assertEquals(20.0, model.purchase.value.quote!!.total, 0.001)
        model.pay()
        val sent = api.paid.single()
        assertEquals(20.0, sent.expectedTotal, 0.001)
        assertEquals(listOf("h1", "aprobada", "ana@cine.test"), listOf(sent.holdId, sent.card, sent.customer.email))
        assertEquals("o1", model.purchase.value.approved?.orderId)
        assertNull(holds.hold.value)
        assertTrue(cart.lines.value.isEmpty())
        assertFalse(flow.isPending())
    }

    @Test fun `la compra pagada se vacía aunque la pantalla se cierre enseguida`() = runTest {
        cart.add(CartLine(1, 2))
        val saving = CompletableDeferred<Unit>()
        api.payAnswers += { documents.gate = saving; Payment("k", PaymentState.APPROVED, 11.0, orderId = "o1") }
        val model = checkout().apply { pay() }
        model.viewModelScope.cancel()
        saving.complete(Unit)
        assertTrue(cart.lines.value.isEmpty())
        assertNull(holds.hold.value)
        assertFalse(flow.isPending())
    }

    @Test fun `dos toques en pagar cobran una sola vez`() = runTest {
        api.gate = CompletableDeferred(); approve()
        val model = checkout().apply { pay(); pay() }
        assertTrue(model.state.value.busy && holds.paying)
        api.gate!!.complete(Unit)
        assertEquals(1, api.paid.size)
        assertFalse(holds.paying)
    }

    @Test fun `un rechazo muestra el motivo, conserva los asientos y deja reintentar`() = runTest {
        api.payAnswers += { throw ApiException(402, "PAYMENT_REJECTED", "El banco rechazó la tarjeta") }
        approve()
        val model = checkout().apply { choose("rechazada"); pay() }
        assertEquals(UiText.Plain("El banco rechazó la tarjeta"), model.state.value.failure)
        assertEquals("h1", holds.hold.value?.id)
        model.choose("aprobada"); assertNull(model.state.value.failure)
        model.pay()
        assertEquals("o1", model.purchase.value.approved?.orderId)
    }

    @Test fun `usar puntos descuenta el máximo que permite el servidor`() = runTest {
        approve()
        val model = checkout().apply { usePoints(true) }
        assertEquals(250, api.quotes.last().points)
        assertEquals(8.5, model.purchase.value.quote!!.total, 0.001)
        model.pay()
        assertEquals(PaymentMethod.CARD to 250, api.paid.single().let { it.method to it.points })
    }

    @Test fun `si los puntos cubren todo no se manda tarjeta`() = runTest {
        api.available = 5000; approve()
        checkout().apply { usePoints(true); pay() }
        assertEquals(PaymentMethod.POINTS to null, api.paid.single().let { it.method to it.card })
    }

    @Test fun `quien no ha aceptado los términos lo hace antes de pagar`() = runTest {
        api.termsAccepted = false; approve()
        val model = checkout().apply { pay() }
        assertEquals(setOf("aceptaTerminos", "mayorDe15"), model.state.value.errors.keys)
        assertTrue(api.paid.isEmpty())
        model.set("aceptaTerminos", "1"); model.set("mayorDe15", "1"); model.pay()
        assertEquals(listOf("terminos v2", "pago"), api.log)
    }

    @Test fun `sobre el límite pide los datos de la factura`() = runTest {
        api.needsBilling = true; approve()
        val model = checkout().apply { pay() }
        assertEquals(setOf("facturacion.documento"), model.state.value.errors.keys)
        assertEquals("Ana Vera", model.state.value["facturacion.nombre"])
        model.set("facturacion.documento", "1710034065"); model.pay()
        assertEquals(Billing(DocumentType.CEDULA, "1710034065", "Ana Vera"), api.paid.single().billing)
    }

    private val visa = SavedCard(5, "Visa", "4242", 8, 2029)

    @Test fun `con una tarjeta guardada se manda solo su identificador`() = runTest {
        api.savedCards = listOf(visa); approve()
        val model = checkout()
        assertEquals(5, model.purchase.value.savedCard)
        model.pay()
        assertEquals(null to 5, api.paid.single().let { it.card to it.savedCard })
    }

    @Test fun `elegir una de prueba deja la guardada, y las vencidas no se ofrecen`() = runTest {
        api.savedCards = listOf(SavedCard(4, "Visa", "1111", 11, 2026), SavedCard(6, "Visa", "2222", 12, 2026), visa)
        approve()
        val model = checkout()
        assertEquals(listOf(6, 5), model.purchase.value.savedCards.map { it.id })
        model.choose("aprobada"); model.pay()
        assertEquals("aprobada" to null, api.paid.single().let { it.card to it.savedCard })
    }

    @Test fun `si la tarjeta se quitó en la web, se dice y se puede pagar con otra`() = runTest {
        api.savedCards = listOf(visa)
        api.payAnswers += { api.savedCards = emptyList(); throw ApiException(404, "CARD_NOT_FOUND", "Tarjeta no encontrada") }
        approve()
        val model = checkout().apply { pay() }
        assertEquals(UiText.Plain("Tarjeta no encontrada"), model.state.value.failure)
        assertTrue(model.purchase.value.savedCards.isEmpty())
        model.pay()
        assertEquals("aprobada" to null, api.paid.last().let { it.card to it.savedCard })
    }

    @Test fun `la factura va a consumidor final salvo que haya datos guardados o se pidan`() = runTest {
        approve()
        checkout().pay()
        assertNull(api.paid.single().billing)
        api.current = hold(); holds.load(); approve()
        val model = checkout().apply { bill(own = true); pay() }
        assertEquals(setOf("facturacion.documento"), model.state.value.errors.keys)
        model.bill(own = false); model.pay()
        assertNull(api.paid.last().billing)
    }

    @Test fun `los datos de facturación guardados llegan escritos`() = runTest {
        api.savedBilling = Billing(DocumentType.RUC, "1790011674001", "Cine S.A.", "Quito"); approve()
        val model = checkout()
        assertTrue(model.purchase.value.ownBilling)
        model.pay()
        assertEquals(api.savedBilling, api.paid.single().billing)
    }

    @Test fun `si la cuenta tarda en llegar, no cambia lo que ya se eligió ni se escribió`() = runTest {
        api.savedCards = listOf(visa); api.savedBilling = Billing(DocumentType.RUC, "1790011674001", "Cine S.A.", "Quito"); approve()
        api.accountGate = CompletableDeferred()
        val model = checkout().apply { choose("aprobada"); bill(own = true); set("facturacion.documento", "1710034065") }
        api.accountGate!!.complete(Unit)
        assertEquals(listOf(visa), model.purchase.value.savedCards)
        model.pay()
        assertEquals("aprobada" to null, api.paid.single().let { it.card to it.savedCard })
        assertEquals("1710034065", api.paid.single().billing?.document)
    }

    @Test fun `si el precio cambió, muestra el nuevo antes de cobrar`() = runTest {
        api.payAnswers += { api.available = 0; throw ApiException(409, "PRICE_CHANGED", "El precio cambió") }
        val model = checkout()
        val before = api.quotes.size
        model.pay()
        assertTrue(api.quotes.size > before)
        assertEquals(UiText.Plain("El precio cambió"), model.state.value.failure)
        assertNull(model.purchase.value.approved)
    }

    @Test fun `un pago sin confirmar no deja pagar otra vez y se puede comprobar`() = runTest(main.dispatcher) {
        api.payAnswers += { throw java.io.IOException("corte") }
        repeat(10) { api.statusAnswers += { throw java.io.IOException("sin red") } }
        val model = checkout().apply { pay() }
        testScheduler.advanceTimeBy(40_000)
        assertTrue(model.purchase.value.unconfirmed)
        model.pay()
        assertEquals(1, api.paid.size)
        api.statusAnswers += { Payment("k", PaymentState.APPROVED, 11.0, orderId = "o9") }
        model.checkAgain()
        assertEquals("o9", model.purchase.value.approved?.orderId)
    }

    @Test fun `al reabrir la app con un pago pendiente pregunta antes de nada`() = runTest(main.dispatcher) {
        api.payAnswers += { throw java.io.IOException("corte") }
        repeat(10) { api.statusAnswers += { throw java.io.IOException("sin red") } }
        flow.pay(paymentRequest())
        api.statusAnswers += { Payment("k", PaymentState.APPROVED, 11.0, orderId = "o9") }
        assertEquals("o9", checkout().purchase.value.approved?.orderId)
    }

    @Test fun `un pedido solo de snacks elige el día de retiro`() = runTest {
        api.current = null; cart.add(CartLine(1, 1)); approve()
        val model = checkout()
        assertEquals(8, model.purchase.value.pickupDays.size)
        model.pickUpOn(TODAY.plusDays(2)); model.pay()
        assertEquals(TODAY.plusDays(2), api.paid.single().pickup)
    }

    @Test fun `con función no se elige día y sin nada no hay compra`() = runTest {
        assertTrue(checkout().purchase.value.pickupDays.isEmpty())
        api.current = null; holds.load()
        assertTrue(checkout().purchase.value.empty)
    }
}

/** Lo que se pone al día al volver a la app */
class AppTest : BookingTest() {
    private val fresh = ANA.copy(email = "nueva@cine.test")
    private val verifying = object : BookingApi() {
        override suspend fun verify() = answer(Verified(fresh))
        override suspend fun tickets() = answer(emptyList<Ticket>())
    }

    private fun app() = AppViewModel(session, holds, flow, TicketsRepository(verifying, documents, session, scope), verifying)

    @Test fun `si el correo cambió en la web, las compras usan el nuevo`() = runTest {
        app().resume()
        assertEquals("nueva@cine.test", session.state.value.user?.email)
    }

    @Test fun `la respuesta de otra cuenta no cambia la que está abierta`() = runTest {
        session.signIn(User(8, "Otra", "otra@cine.test"), "token2")
        app().resume()
        assertEquals("otra@cine.test", session.state.value.user?.email)
    }

    @Test fun `el pago sin confirmar se avisa y deja de avisarse solo`() = runTest(main.dispatcher) {
        val app = app()
        api.payAnswers += { throw java.io.IOException("corte") }
        repeat(10) { api.statusAnswers += { throw java.io.IOException("sin red") } }
        flow.pay(paymentRequest())
        assertTrue(app.paymentPending.value)
        flow.finish()
        assertFalse(app.paymentPending.value)
    }

    @Test fun `una reserva que se paga en otro lado se vuelve a consultar`() = runTest {
        api.current = hold(state = HoldState.PAYING); holds.load()
        assertTrue(holds.busy)
        api.current = null
        app().resume()
        assertNull(holds.hold.value)
    }
}
