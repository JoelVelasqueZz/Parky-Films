package com.parkyfilms.app

import com.google.zxing.BinaryBitmap
import com.google.zxing.MultiFormatReader
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.orders.HistoryViewModel
import com.parkyfilms.app.orders.OrderViewModel
import com.parkyfilms.app.tickets.Countdown
import com.parkyfilms.app.tickets.Reminder
import com.parkyfilms.app.tickets.countdown
import com.parkyfilms.app.tickets.dueNow
import com.parkyfilms.app.tickets.nextTicket
import com.parkyfilms.app.tickets.qrMatrix
import com.parkyfilms.app.tickets.remindersFor
import com.parkyfilms.app.tickets.ticketAtHand
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.Page
import com.parkyfilms.core.data.network.Pagination
import com.parkyfilms.core.data.orders.TicketsRepository
import com.parkyfilms.core.model.*
import java.time.Duration
import java.time.Instant
import java.time.LocalTime
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

private val NOW: Instant = Instant.parse("2026-12-31T20:00:00Z")

private fun ticket(id: String, startsIn: Duration, usedAt: Instant? = null) =
    Ticket(id, "CODIGO$id", "Duna", null, TODAY, LocalTime.of(19, 50), "Sala 4", listOf("C1", "C2"), NOW.plus(startsIn), usedAt)

private class OrdersApi : FakeApi() {
    var tickets = listOf(ticket("o1", Duration.ofHours(3)))
    var refund = 12.0
    val cancelled = mutableListOf<Double>()
    val answers = mutableListOf<ChangeAnswer>()
    var failOnce: ApiException? = null
    val pages = mutableListOf<Pair<String, Int>>()
    var state = OrderState.COMPLETED
    var gate: CompletableDeferred<Unit>? = null

    override suspend fun tickets() = answer(tickets)
    override suspend fun order(id: String) = answer(OrderDetail(id, 12.0, 11.0, method = "tarjeta", state = state, createdAt = NOW))
    override suspend fun cancellation(id: String) = answer(Cancellation(true, refund = refund, pointsReturned = 50))
    override suspend fun cancel(id: String, body: CancelRequest) {
        failOnce?.let { failOnce = null; throw it }
        cancelled += body.expectedRefund; tickets = emptyList(); state = OrderState.REFUNDED
    }
    override suspend fun answerChange(id: String, body: ChangeAnswer) { answers += body }
    override suspend fun orders(kind: String, page: Int, limit: Int): Page<OrderSummary> {
        pages += kind to page
        if (kind == "entradas") gate?.await()
        return answer(Page(List(2) { OrderSummary("$kind-$page-$it", 5.0, OrderState.COMPLETED, NOW) }, Pagination(page, hasMore = page < 2)))
    }
    override suspend fun barOrders() = answer(listOf(BarOrder("bar-1-0", BarOrderState.READY, TODAY, "Combo")))
}

@OptIn(ExperimentalCoroutinesApi::class)
class TicketsTest {
    @get:Rule val main = MainDispatcherRule()
    private val api = OrdersApi()
    private val session = testSession()
    private val documents = FakeDocuments()
    private fun repository() = TicketsRepository(api, documents, session, CoroutineScope(SupervisorJob() + UnconfinedTestDispatcher(main.dispatcher.scheduler)))

    @Test fun `las entradas que guardó la primera versión se siguen viendo sin conexión`() = runTest {
        session.signIn(ANA, "token")
        repository().refresh()
        val now = documents.find("tickets")!!
        assertTrue("\"items\":[" in now.json)
        documents.save(now.copy(json = now.json.replace("\"items\":[", "\"tickets\":[")))
        api.offline = true
        assertEquals(listOf("o1"), repository().tickets.first().map { it.orderId })
    }

    @Test fun `la entrada se ve sin conexión, también al volver a abrir la app`() = runTest {
        session.signIn(ANA, "token")
        repository().refresh()
        api.offline = true
        val again = repository()
        assertEquals("CODIGOo1", again.tickets.first().single().code)
        assertTrue(runCatching { again.refresh() }.isFailure)
        assertEquals(1, again.tickets.first().size)
    }

    @Test fun `al cerrar la sesión no queda ninguna entrada en el teléfono`() = runTest {
        session.signIn(ANA, "token")
        val tickets = repository().apply { refresh() }
        session.signOut()
        assertTrue(tickets.tickets.first().isEmpty())
        assertFalse(documents.everything().contains("CODIGOo1"))
    }

    @Test fun `la próxima entrada es la primera sin usar, aunque ya esté empezando`() {
        val soon = ticket("a", Duration.ofHours(5))
        val sooner = ticket("b", Duration.ofMinutes(40))
        assertEquals(sooner, nextTicket(listOf(soon, sooner), NOW))
        assertNull(nextTicket(listOf(ticket("c", Duration.ofHours(-4))), NOW))
        // La que ya se usó deja de estorbar; la que está empezando, no
        assertEquals(soon, nextTicket(listOf(sooner.copy(usedAt = NOW), soon), NOW))
        assertEquals("d", nextTicket(listOf(ticket("d", Duration.ofMinutes(-10))), NOW)?.orderId)
    }

    @Test fun `la entrada ocupa sitio en la cartelera solo desde una hora antes, o si el cine cambió algo`() {
        val later = ticket("a", Duration.ofMinutes(61))
        assertNull(ticketAtHand(listOf(later), NOW))
        assertEquals("b", ticketAtHand(listOf(later, ticket("b", Duration.ofMinutes(60))), NOW)?.orderId)
        assertEquals("c", ticketAtHand(listOf(ticket("c", Duration.ofMinutes(-10))), NOW)?.orderId)
        val moved = ticket("d", Duration.ofDays(9)).copy(changePending = true)
        assertEquals(moved, ticketAtHand(listOf(moved), NOW))
    }

    @Test fun `la cuenta regresiva habla como una persona`() {
        assertEquals(Countdown.Minutes(42), countdown(NOW.plusSeconds(42 * 60), NOW))
        assertEquals(Countdown.Minutes(1), countdown(NOW.plusSeconds(20), NOW))
        assertEquals(Countdown.Hours(2, 5), countdown(NOW.plusSeconds(125 * 60), NOW))
        assertEquals(Countdown.Days(3), countdown(NOW.plus(Duration.ofHours(75)), NOW))
        assertEquals(Countdown.Started, countdown(NOW.minusSeconds(1), NOW))
    }

    @Test fun `cada entrada por usar tiene su aviso, y ninguno en el pasado`() {
        val tickets = listOf(ticket("a", Duration.ofHours(3)), ticket("b", Duration.ofMinutes(90)), ticket("c", Duration.ofHours(9), usedAt = NOW))
        assertEquals(listOf(Reminder("a", NOW.plus(Duration.ofHours(1)))), remindersFor(tickets, minutes = 120, now = NOW))
        // Primero la que antes empieza
        assertEquals(listOf("b", "a"), remindersFor(tickets, minutes = 30, now = NOW).map { it.orderId })
        assertTrue(remindersFor(tickets, minutes = null, now = NOW).isEmpty())
    }

    @Test fun `al llegar la hora avisa con los datos nuevos, y calla si la entrada ya no vale`() {
        val planned = NOW.plus(Duration.ofHours(1))
        val late = planned.plusSeconds(400)
        val kept = ticket("a", Duration.ofHours(3))
        val moved = ticket("b", Duration.ofHours(3))
        val cancelled = ticket("c", Duration.ofHours(3))
        val later = ticket("d", Duration.ofHours(8))
        val fresh = listOf(kept.copy(room = "Sala 2"), moved.copy(startsAt = NOW.plus(Duration.ofHours(6))), later)
        assertEquals(listOf("Sala 2"), dueNow(listOf(kept, moved, cancelled, later), fresh, planned, minutes = 120, now = late).map { it.room })
        // El teléfono estuvo apagado y la función ya empezó
        assertTrue(dueNow(listOf(kept), listOf(kept), planned, minutes = 120, now = NOW.plus(Duration.ofHours(4))).isEmpty())
    }

    @Test fun `el QR se lee y dice el código de la entrada`() {
        val ticket = ticket("VUVD82DNHU", Duration.ofHours(1))
        val matrix = qrMatrix(ticket.qrContent)
        val scale = 6
        val side = matrix.width * scale
        val pixels = IntArray(side * side) { i -> if (matrix[i % side / scale, i / side / scale]) 0xFF000000.toInt() else -1 }
        val read = MultiFormatReader().decode(BinaryBitmap(HybridBinarizer(RGBLuminanceSource(side, side, pixels))))
        assertEquals("PF-T1:CODIGOVUVD82DNHU", read.text)
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class OrdersTest {
    @get:Rule val main = MainDispatcherRule()
    private val api = OrdersApi()
    private val session = testSession()
    private val tickets by lazy { TicketsRepository(api, FakeDocuments(), session, CoroutineScope(SupervisorJob() + UnconfinedTestDispatcher(main.dispatcher.scheduler))) }
    private fun order() = OrderViewModel("o1", api, tickets)

    @Test fun `cancelar muestra primero lo que pasa y manda el reembolso que se vio`() = runTest {
        tickets.refresh()
        val model = order().apply { askToCancel() }
        assertEquals(12.0, model.state.value.preview!!.refund, 0.001)
        assertTrue(api.cancelled.isEmpty())
        model.cancel()
        assertEquals(listOf(12.0), api.cancelled)
        assertNull(model.state.value.preview)
        assertEquals(OrderState.REFUNDED, (model.state.value.order)?.state)
        assertTrue(tickets.tickets.first().isEmpty())
    }

    @Test fun `un pedido solo de snacks también dice si se puede cancelar`() = runTest {
        assertTrue(order().state.value.policy!!.allowed)
    }

    @Test fun `si el reembolso cambió, no cancela y vuelve a mostrarlo`() = runTest {
        val model = order().apply { askToCancel() }
        api.refund = 6.0
        api.failOnce = ApiException(409, "REFUND_CHANGED", "El reembolso cambió")
        model.cancel()
        assertTrue(api.cancelled.isEmpty())
        assertEquals(6.0, model.state.value.preview!!.refund, 0.001)
        assertEquals(UiText.Plain("El reembolso cambió"), model.state.value.message)
    }

    @Test fun `el nuevo horario se acepta con un toque y el reembolso se confirma antes`() = runTest {
        val model = order().apply { acceptChange() }
        assertEquals(listOf(ChangeAnswer.ACCEPT), api.answers)
        model.askToRefundChange()
        assertEquals(1, api.answers.size)
        model.cancel()
        assertEquals(listOf(ChangeAnswer.ACCEPT, ChangeAnswer.REFUND), api.answers)
        assertTrue(api.cancelled.isEmpty())
    }

    @Test fun `el historial carga por páginas y separa entradas de snacks`() = runTest {
        val model = HistoryViewModel(api)
        assertEquals(2, model.state.value.orders.size)
        model.more(); model.more()
        assertEquals(listOf("entradas" to 1, "entradas" to 2), api.pages)
        assertEquals(4, model.state.value.orders.size)
        model.show(OrderKind.SNACKS)
        assertEquals(BarOrderState.READY, model.state.value.barStates["bar-1-0"])
        assertEquals("bar" to 1, api.pages.last())
    }

    @Test fun `lo que llega tarde no se mezcla con la otra pestaña`() = runTest {
        val model = HistoryViewModel(api)
        api.gate = CompletableDeferred()
        model.refresh(); model.more()
        model.show(OrderKind.SNACKS)
        api.gate!!.complete(Unit)
        assertTrue(model.state.value.orders.all { it.id.startsWith("bar-") })
    }

    @Test fun `un fallo al pedir más conserva lo que ya se ve`() = runTest {
        val model = HistoryViewModel(api)
        api.offline = true
        model.more()
        assertEquals(2, model.state.value.orders.size)
        assertTrue(model.state.value.failure != null)
        api.offline = false
        model.more()
        assertEquals(4, model.state.value.orders.size)
        assertNull(model.state.value.failure)
    }
}
