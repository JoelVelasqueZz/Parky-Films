package com.parkyfilms.app

import com.parkyfilms.core.data.network.Envelope
import com.parkyfilms.core.model.Customer
import com.parkyfilms.core.model.HeldSeat
import com.parkyfilms.core.model.HeldShowtime
import com.parkyfilms.core.model.Hold
import com.parkyfilms.core.model.HoldRequest
import com.parkyfilms.core.model.HoldState
import com.parkyfilms.core.model.Payment
import com.parkyfilms.core.model.PaymentMethod
import com.parkyfilms.core.model.PaymentRequest
import com.parkyfilms.core.model.TicketType
import java.time.Instant
import java.time.LocalTime

/** La hora del servidor no coincide con la del teléfono: no debe importar */
private val SERVER_TIME: Instant = Instant.parse("2020-01-01T00:00:00Z")

fun hold(id: String = "h1", seconds: Long = 600, state: HoldState = HoldState.ACTIVE, showtimeId: String = "a", seats: List<Int> = listOf(1)) = Hold(
    id, state, SERVER_TIME.plusSeconds(seconds), SERVER_TIME,
    HeldShowtime(showtimeId, TODAY, LocalTime.of(19, 50), "Sala 4", "2D", "doblada", 1, "Duna"),
    seats.map { HeldSeat(it, "A$it", false, TicketType.ADULT, 5.5) },
)

fun paymentRequest() = PaymentRequest("", PaymentMethod.CARD, "aprobada", 11.0, Customer("Ana Vera", "ana@cine.test"), holdId = "h1")

/** Contesta lo que cada prueba le prepara, en orden */
open class PurchaseApi : FakeApi() {
    var current: Hold? = null
    val reserved = mutableListOf<HoldRequest>()
    val released = mutableListOf<String>()
    val paid = mutableListOf<PaymentRequest>()
    val payAnswers = ArrayDeque<suspend () -> Payment>()
    val statusAnswers = ArrayDeque<suspend () -> Payment>()
    var checks = 0
    var reserveFailure: Exception? = null

    override suspend fun currentHold() = answer(Envelope(current))
    override suspend fun reserve(body: HoldRequest): Hold {
        reserved += body
        reserveFailure?.let { throw it }
        return answer(hold(showtimeId = body.showtimeId, seats = body.seats.map { it.seatId })).also { current = it }
    }
    override suspend fun release(holdId: String) { answer(Unit); released += holdId; current = null }
    override suspend fun pay(body: PaymentRequest): Payment { paid += body; return payAnswers.removeFirst()() }
    override suspend fun payment(key: String): Payment { checks++; return statusAnswers.removeFirst()() }
}
