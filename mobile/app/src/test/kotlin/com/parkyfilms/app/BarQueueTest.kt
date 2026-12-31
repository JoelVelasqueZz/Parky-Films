package com.parkyfilms.app

import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.staff.BarQueueViewModel
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.*
import java.net.SocketTimeoutException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test

class BarQueueTest {
    @get:Rule val main = MainDispatcherRule()

    /** Como el servidor: cada paso solo desde el anterior */
    private inner class BarApi : FakeApi() {
        val orders = linkedMapOf("a" to BarOrderState.PREPARING, "b" to BarOrderState.READY, "c" to BarOrderState.PAID)
        val sent = mutableListOf<Pair<String, BarOrderState>>()
        var gate: CompletableDeferred<Unit>? = null
        var cut = false
        var role = "empleado"

        override suspend fun barQueue() = answer(orders.map { (id, state) -> BarOrder(id, state, TODAY, "1 × Agua") })
        override suspend fun advanceBarOrder(orderId: String, body: BarAdvance) {
            sent += orderId to body.state
            gate?.await()
            if (role == "cliente") throw ApiException(403, "INSUFFICIENT_PERMISSIONS", "Acceso denegado")
            if (offline) throw java.net.ConnectException()
            if (orders[orderId]!!.next != body.state) throw ApiException(409, "INVALID_STATE", "No puede pasar")
            orders[orderId] = body.state
            if (cut) throw SocketTimeoutException()
        }
        override suspend fun verify() = Verified(User(3, "Eva", "eva@cine.test", role))
    }

    private val api = BarApi()
    private val session = testSession()
    private fun bar() = BarQueueViewModel(api, session).apply { refresh() }
    private fun BarQueueViewModel.order(id: String) = state.value.orders!!.single { it.orderId == id }

    @Before fun signIn() = runTest { session.signIn(User(3, "Eva", "eva@cine.test", "empleado"), "token") }

    @Test fun `cada pedido pasa por preparando, listo y entregado, sin saltos`() = runTest(main.dispatcher) {
        val bar = bar()
        for (state in listOf(BarOrderState.PREPARING, BarOrderState.READY, BarOrderState.DELIVERED)) {
            bar.advance(bar.order("c")); advanceUntilIdle()
            assertEquals(state, bar.order("c").state)
        }
        bar.advance(bar.order("c")); advanceUntilIdle()
        assertEquals(3, api.sent.size)
    }

    @Test fun `tocar varias veces entrega uno solo, y el que ocupa su lugar no se entrega por error`() = runTest(main.dispatcher) {
        val bar = bar()
        api.gate = CompletableDeferred()
        bar.advance(bar.order("b")); bar.advance(bar.order("b"))
        api.gate!!.complete(Unit); runCurrent()
        // Recién movida la lista, el dedo puede estar sobre otro
        bar.advance(bar.order("a")); advanceUntilIdle()
        assertEquals(listOf("b" to BarOrderState.DELIVERED), api.sent)
        bar.advance(bar.order("a")); advanceUntilIdle()
        assertEquals(2, api.sent.size)
    }

    @Test fun `si la lista se mueve sola, el toque que venía en camino no cuenta`() = runTest(main.dispatcher) {
        val bar = bar()
        advanceUntilIdle()
        api.orders.remove("a")
        bar.refresh()
        bar.advance(bar.order("b"))
        assertTrue(api.sent.isEmpty())
        advanceUntilIdle()
        bar.refresh()
        // Sin cambios, no hay que esperar
        bar.advance(bar.order("b")); advanceUntilIdle()
        assertEquals(listOf("b" to BarOrderState.DELIVERED), api.sent)
    }

    @Test fun `si otra persona ya lo entregó, se dice y se ve como está`() = runTest(main.dispatcher) {
        val bar = bar()
        val old = bar.order("b")
        api.orders["b"] = BarOrderState.DELIVERED
        bar.advance(old); advanceUntilIdle()
        assertEquals(UiText.Res(R.string.order_moved), bar.state.value.problem)
        assertEquals(BarOrderState.DELIVERED, bar.order("b").state)
    }

    @Test fun `si se pierde la respuesta, se mira cómo quedó antes de decir nada`() = runTest(main.dispatcher) {
        val bar = bar()
        api.cut = true
        bar.advance(bar.order("b")); advanceUntilIdle()
        assertNull(bar.state.value.problem)
        assertEquals(BarOrderState.DELIVERED, bar.order("b").state)
        // Y si tampoco se puede mirar, no se adivina
        api.gate = CompletableDeferred()
        bar.advance(bar.order("a"))
        api.offline = true
        api.gate!!.completeExceptionally(SocketTimeoutException())
        advanceUntilIdle()
        assertEquals(UiText.Res(R.string.order_unsure), bar.state.value.problem)
        assertEquals(BarOrderState.PREPARING, bar.order("a").state)
        assertEquals(Failure.Offline, bar.state.value.failure)
        api.offline = false
        bar.refresh()
        assertNull(bar.state.value.problem)
    }

    @Test fun `sin red no cambia nada`() = runTest(main.dispatcher) {
        val bar = bar()
        api.offline = true
        bar.advance(bar.order("b")); advanceUntilIdle()
        assertEquals(BarOrderState.READY, bar.order("b").state)
        assertEquals(BarOrderState.READY, api.orders["b"])
    }

    @Test fun `la lista se renueva sola mientras se mira`() = runTest(main.dispatcher) {
        val bar = BarQueueViewModel(api, session)
        val job = launch { bar.follow() }
        runCurrent()
        api.orders["d"] = BarOrderState.PREPARING
        advanceTimeBy(11_000)
        assertEquals(4, bar.state.value.orders!!.size)
        job.cancel()
    }

    @Test fun `perder el rol cierra el modo empleado`() = runTest(main.dispatcher) {
        val bar = bar()
        api.role = "cliente"
        bar.advance(bar.order("b")); advanceUntilIdle()
        assertFalse(session.state.value.user!!.staff)
    }
}
