package com.parkyfilms.app

import app.cash.turbine.test
import com.parkyfilms.core.data.booking.CartStore
import com.parkyfilms.core.data.booking.HoldEvent
import com.parkyfilms.core.data.booking.HoldStore
import com.parkyfilms.core.data.booking.PaymentFlow
import com.parkyfilms.core.data.booking.PaymentOutcome
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.model.CartLine
import com.parkyfilms.core.model.HoldState
import com.parkyfilms.core.model.Payment
import com.parkyfilms.core.model.PaymentState
import com.parkyfilms.core.model.SeatRequest
import com.parkyfilms.core.model.TicketType
import com.parkyfilms.core.model.User
import java.io.IOException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

private val ANA = User(7, "Ana Vera", "ana@cine.test")

/** Los asientos apartados y su tiempo */
@OptIn(ExperimentalCoroutinesApi::class)
class HoldStoreTest {
    private val api = PurchaseApi()
    private val session = testSession()
    private val documents = FakeDocuments()
    private fun TestScope.payments() = PaymentFlow(api, documents, session, backgroundScope)

    private suspend fun TestScope.store(signedIn: Boolean = true): HoldStore {
        if (signedIn) session.signIn(ANA, "token")
        return HoldStore(api, session, payments(), { testScheduler.currentTime }, backgroundScope).also { runCurrent() }
    }

    @Test fun `el tiempo lo marca el servidor, no el reloj del teléfono`() = runTest {
        val store = store()
        store.reserve("f1", listOf(SeatRequest(1, TicketType.ADULT)))
        runCurrent()
        assertEquals(600, store.secondsLeft.value)
        advanceTimeBy(61_000); runCurrent()
        assertEquals(539, store.secondsLeft.value)
    }

    @Test fun `avisa cuando queda un minuto y suelta los asientos al vencer`() = runTest {
        val store = store()
        store.events.test {
            store.reserve("f1", listOf(SeatRequest(1, TicketType.ADULT)))
            advanceTimeBy(541_000); runCurrent()
            assertEquals(HoldEvent.OneMinuteLeft, awaitItem())
            advanceTimeBy(60_000); runCurrent()
            assertEquals(HoldEvent.Expired, awaitItem())
            assertNull(store.hold.value)
        }
    }

    @Test fun `mientras se cobra no vence, y al terminar el cobro sí`() = runTest {
        val store = store()
        store.reserve("f1", listOf(SeatRequest(1, TicketType.ADULT)))
        store.paying = true
        advanceTimeBy(700_000); runCurrent()
        assertEquals("h1", store.hold.value?.id)
        store.paying = false
        advanceTimeBy(1_100); runCurrent()
        assertNull(store.hold.value)
    }

    @Test fun `con un pago sin confirmar la reserva tampoco vence`() = runTest {
        session.signIn(ANA, "token")
        val payments = payments()
        val store = HoldStore(api, session, payments, { testScheduler.currentTime }, backgroundScope)
        store.reserve("f1", listOf(SeatRequest(1, TicketType.ADULT)))
        api.payAnswers += { throw IOException("corte") }
        repeat(10) { api.statusAnswers += { throw IOException("sin red") } }
        assertEquals(PaymentOutcome.Unconfirmed, payments.pay(paymentRequest()))
        store.events.test {
            advanceTimeBy(700_000); runCurrent()
            expectNoEvents()
            assertEquals("h1", store.hold.value?.id)
        }
    }

    @Test fun `al entrar recupera la reserva que quedó, y al salir de la cuenta la olvida`() = runTest {
        api.current = hold(state = HoldState.PAYING)
        val store = store(signedIn = false)
        assertNull(store.hold.value)
        session.signIn(ANA, "token"); runCurrent()
        assertEquals("h1", store.hold.value?.id)
        assertTrue(store.busy)
        session.signOut(); runCurrent()
        assertNull(store.hold.value)
    }

    @Test fun `sin conexión se conserva la reserva que ya se conocía`() = runTest {
        val store = store()
        store.reserve("f1", listOf(SeatRequest(1, TicketType.ADULT)))
        api.offline = true
        store.load()
        assertEquals("h1", store.hold.value?.id)
    }

    @Test fun `soltar los asientos los quita aunque el servidor no conteste`() = runTest {
        val store = store()
        store.reserve("f1", listOf(SeatRequest(1, TicketType.ADULT)))
        api.offline = true
        store.release()
        assertNull(store.hold.value)
        runCurrent()
        api.offline = false
        store.reserve("f1", listOf(SeatRequest(1, TicketType.ADULT)))
        store.release()
        runCurrent()
        assertEquals(listOf("h1"), api.released)
    }
}

class CartStoreTest {
    private val documents = FakeDocuments()
    private val session: SessionStore = testSession()
    private val popcorn = CartLine(productId = 1, quantity = 1)

    private fun TestScope.cart() = CartStore(documents, session, backgroundScope)

    @Test fun `junta lo igual y separa lo que tiene otras opciones`() = runTest {
        val cart = cart()
        cart.add(popcorn); cart.add(popcorn); cart.add(popcorn.copy(sizeId = 3))
        assertEquals(listOf(2, 1), cart.lines.value.map { it.quantity })
        cart.add(popcorn.copy(quantity = 20))
        assertEquals(CartStore.MAX_PER_LINE, cart.lines.value.first().quantity)
        cart.setQuantity(popcorn, 0)
        assertEquals(listOf(popcorn.copy(sizeId = 3)), cart.lines.value)
    }

    @Test fun `sigue ahí al volver a abrir la app`() = runTest {
        cart().add(popcorn)
        val again = cart()
        again.ready()
        assertEquals(listOf(popcorn), again.lines.value)
    }

    @OptIn(ExperimentalCoroutinesApi::class)
    @Test fun `se vacía al cerrar la sesión, no por comprar sin haber entrado`() = runTest {
        val cart = cart(); cart.ready()
        cart.add(popcorn)
        session.signIn(ANA, "token"); runCurrent()
        assertEquals(1, cart.lines.value.size)
        session.signOut(); runCurrent()
        assertTrue(cart.lines.value.isEmpty())
    }

    @Test fun `quita lo que el cine ya no vende`() = runTest {
        val cart = cart()
        cart.add(popcorn); cart.add(CartLine(2, 1))
        cart.keepOnly(setOf(2))
        assertEquals(listOf(2), cart.lines.value.map { it.productId })
    }
}

/** Un intento de pago no puede cobrar dos veces ni dejar a nadie sin saber qué pasó */
class PaymentFlowTest {
    private val api = PurchaseApi()
    private val documents = FakeDocuments()
    private val session = testSession()
    private val flow = flow()

    private fun flow() = PaymentFlow(api, documents, session, CoroutineScope(Dispatchers.Unconfined))

    @Before fun signIn() = runTest { session.signIn(ANA, "token") }

    private fun payment(state: PaymentState, reason: String? = null) = Payment("", state, 11.0, reason, orderId = "o1")

    @Test fun `aprobado a la primera`() = runTest {
        api.payAnswers += { payment(PaymentState.APPROVED) }
        val outcome = flow.pay(paymentRequest())
        assertEquals("o1", (outcome as PaymentOutcome.Approved).payment.orderId)
        assertTrue(flow.isPending()) // hasta mostrar la entrada
        flow.finish()
        assertFalse(flow.isPending())
    }

    @Test fun `rechazado dice el motivo y el siguiente intento usa otra clave`() = runTest {
        api.payAnswers += { throw ApiException(402, "PAYMENT_REJECTED", "El banco rechazó la tarjeta") }
        api.payAnswers += { payment(PaymentState.APPROVED) }
        val failure = (flow.pay(paymentRequest()) as PaymentOutcome.NotCharged).failure as Failure.Rejected
        assertEquals("El banco rechazó la tarjeta", failure.message)
        flow.pay(paymentRequest())
        assertNotEquals(api.paid[0].key, api.paid[1].key)
    }

    @Test fun `el banco no contesta es una respuesta, no un corte`() = runTest {
        api.payAnswers += { throw ApiException(504, "PAYMENT_NO_RESPONSE", "El banco no respondió") }
        assertTrue((flow.pay(paymentRequest()) as PaymentOutcome.NotCharged).failure is Failure.Rejected)
        assertEquals(0, api.checks)
    }

    @Test fun `tras un corte pregunta qué pasó en vez de cobrar otra vez`() = runTest {
        api.payAnswers += { throw IOException("corte") }
        api.statusAnswers += { throw IOException("sin red") }
        api.statusAnswers += { payment(PaymentState.PROCESSING) }
        api.statusAnswers += { payment(PaymentState.APPROVED) }
        assertTrue(flow.pay(paymentRequest()) is PaymentOutcome.Approved)
        assertEquals(1, api.paid.size)
        assertEquals(3, api.checks)
    }

    @Test fun `si el servidor no lo recibió, repetir la misma compra usa la misma clave`() = runTest {
        api.payAnswers += { throw IOException("corte") }
        api.payAnswers += { payment(PaymentState.APPROVED) }
        repeat(2) { api.statusAnswers += { throw ApiException(404, "NOT_FOUND", "No existe") } }
        assertEquals(Failure.Offline, (flow.pay(paymentRequest()) as PaymentOutcome.NotCharged).failure)
        assertFalse(flow.isPending())
        flow.pay(paymentRequest())
        assertEquals(api.paid[0].key, api.paid[1].key)
    }

    @Test fun `una compra distinta nunca reutiliza la clave`() = runTest {
        api.payAnswers += { throw IOException("corte") }
        api.payAnswers += { payment(PaymentState.APPROVED) }
        repeat(2) { api.statusAnswers += { throw ApiException(404, "NOT_FOUND", "No existe") } }
        flow.pay(paymentRequest())
        flow.pay(paymentRequest().copy(points = 100))
        assertNotEquals(api.paid[0].key, api.paid[1].key)
    }

    @Test fun `si la app se cierra a mitad, al volver se entera de qué pasó`() = runTest {
        api.payAnswers += { throw IOException("corte") }
        repeat(10) { api.statusAnswers += { throw IOException("sin red") } }
        assertEquals(PaymentOutcome.Unconfirmed, flow.pay(paymentRequest()))

        val reopened = flow()
        assertTrue(reopened.isPending())
        api.statusAnswers += { payment(PaymentState.APPROVED) }
        assertTrue(reopened.resume() is PaymentOutcome.Approved)
        assertEquals(1, api.paid.size)
    }

    @Test fun `la clave queda guardada antes de enviar el pago`() = runTest {
        var savedBeforeSending = false
        api.payAnswers += { savedBeforeSending = flow().isPending(); payment(PaymentState.APPROVED) }
        flow.pay(paymentRequest())
        assertTrue(savedBeforeSending)
    }

    @Test fun `sin pago pendiente no hay nada que preguntar`() = runTest {
        assertNull(flow.resume())
        assertEquals(0, api.checks)
    }

    @Test fun `el resultado guardado no incluye los datos de la persona`() = runTest {
        api.payAnswers += { payment(PaymentState.APPROVED) }
        flow.pay(paymentRequest())
        assertFalse(documents.everything().contains("ana@cine.test"))
    }

    @Test fun `el intento es de quien pagó, aunque otra persona use el teléfono`() = runTest {
        api.payAnswers += { throw IOException("corte") }
        repeat(10) { api.statusAnswers += { throw IOException("sin red") } }
        flow.pay(paymentRequest())
        assertTrue(flow.pending.value)

        session.signIn(User(8, "Otra", "otra@cine.test"), "token2")
        assertFalse(flow.pending.value)
        assertNull(flow.resume())

        session.signIn(ANA, "token3")
        assertTrue(flow.pending.value)
        api.statusAnswers += { payment(PaymentState.APPROVED) }
        assertTrue(flow.resume() is PaymentOutcome.Approved)
        flow.finish()
        assertFalse(flow.pending.value)
    }
}
