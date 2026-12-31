package com.parkyfilms.app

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
import com.parkyfilms.core.model.*
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test

private val ANA = User(7, "Ana Vera", "ana@cine.test")

/** El servidor con una función, su sala y sus precios */
class BookingApi : PurchaseApi() {
    var rating = "12+"
    var started = false
    var taken = setOf<Int>()
    var available = 250
    var needsBilling = false
    var termsAccepted = true
    val quotes = mutableListOf<Purchase>()
    val log = mutableListOf<String>()
    var gate: CompletableDeferred<Unit>? = null

    override suspend fun showtime(id: String) = answer(
        ShowtimeDetail(id, 1, "Duna", null, TODAY, java.time.LocalTime.of(19, 50), "Sala 4", 5.5, "2D", "doblada", rating, started),
    )
    override suspend fun seats(showtimeId: String) = answer(
        (1..12).map { Seat(it, if (it <= 6) "A" else "B", (it - 1) % 6 + 1, vip = it > 6, sold = it in taken, price = if (it > 6) 8.25 else 5.5) },
    )
    override suspend fun rates() = Rates()
    override suspend fun checkoutOptions() = answer(CheckoutOptions(listOf(TestCard("aprobada", "Aprobada", ""), TestCard("rechazada", "Rechazada", ""))))
    override suspend fun account() = answer(Account(termsAccepted = termsAccepted))
    override suspend fun legal() = answer(Legal("v2", "", LegalText("", emptyList()), LegalText("", emptyList())))
    override suspend fun acceptTerms(body: TermsAcceptance) { log += "terminos ${body.version}"; termsAccepted = true }
    override suspend fun quote(body: Purchase): Quote {
        quotes += body
        val before = 11.0 + body.products.sumOf { it.quantity * 4.5 }
        val max = minOf(available, (before * 100).toInt())
        return answer(Quote(null, emptyList(), emptyList(), before, 0.0, 0.0, before, QuotedPoints(available, max, body.points, body.points / 100.0, 10), before - body.points / 100.0, needsBilling))
    }
    override suspend fun pay(body: PaymentRequest): Payment { log += "pago"; gate?.await(); return super.pay(body) }
    override suspend fun reserve(body: HoldRequest): Hold { gate?.await(); return super.reserve(body) }
}

@OptIn(ExperimentalCoroutinesApi::class)
abstract class BookingTest {
    @get:Rule val main = MainDispatcherRule()
    protected val api = BookingApi()
    protected val session = testSession()
    protected val documents = FakeDocuments()
    private val scope = CoroutineScope(SupervisorJob() + UnconfinedTestDispatcher(main.dispatcher.scheduler))
    protected val holds by lazy { HoldStore(api, session, { main.dispatcher.scheduler.currentTime }, scope) }
    protected val cart by lazy { CartStore(documents, session, scope) }
    protected val flow by lazy { PaymentFlow(api, documents) }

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

    @Test fun `una función que ya empezó no se puede comprar`() = runTest {
        api.started = true
        val model = seats()
        assertTrue(model.state.value.started)
        assertTrue(model.state.value.rows.isEmpty())
    }
}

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
        testScheduler.advanceUntilIdle()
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
