package com.parkyfilms.core.demo

import com.parkyfilms.core.model.*
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.util.Locale
import java.util.UUID
import kotlin.random.Random

/** Vender, cancelar y canjear, con las reglas del servidor. Cada operación devuelve el estado siguiente */
internal class DemoCinema(private val catalog: DemoCatalog) {
    val pricing = DemoPricing(catalog)

    fun hold(show: Show, seats: List<Pair<Seat, TicketType>>, now: Instant) = DemoHold(
        id = UUID.randomUUID().toString(),
        showtime = show.slot.let { slot ->
            val movie = catalog.movie(slot.movieId)!!
            HeldShowtime(show.id, show.date, slot.time, slot.room, slot.format, slot.language, movie.id, movie.title, movie.poster)
        },
        endsAt = show.endsAt.atZone(CINEMA_ZONE).toInstant(),
        seats = seats.map { (seat, type) -> HeldSeat(seat.id, seat.name, seat.vip, type, pricing.fare(seat.price, type)) },
        expiresAt = now.plus(Duration.ofMinutes(catalog.rates.holdMinutes.toLong())),
    )

    /** La reserva guarda lo que paga cada entrada: para las promociones hace falta el precio del asiento */
    fun priced(show: Show, seats: List<HeldSeat>): List<PricedSeat> {
        val plan = catalog.seats(show).associateBy { it.id }
        return seats.map { PricedSeat(it.name, it.vip, it.type, plan.getValue(it.seatId).price) }
    }

    /** @return el estado con la compra hecha, y la compra */
    fun sell(state: DemoState, quote: Quote, hold: DemoHold?, method: String, now: Instant, day: LocalDate): Pair<DemoState, DemoOrder> {
        val order = DemoOrder(
            id = UUID.randomUUID().toString(), code = code(TICKET_CODE, 10), quote = quote, seatIds = hold?.seats.orEmpty().map { it.seatId },
            method = method, createdAt = now, day = hold?.showtime?.date ?: day,
            startsAt = hold?.showtime?.let { it.date.atTime(it.time).atZone(CINEMA_ZONE).toInstant() }, endsAt = hold?.endsAt,
            pointsEarned = quote.points.toEarn,
        )
        return state.copy(orders = state.orders + order)
            .move(PointsKind.USED, quote.points.used, "Descuento en una compra", now)
            .move(PointsKind.EARNED, order.pointsEarned, "Compra - Orden ${order.id} ($${String.format(Locale.US, "%.2f", quote.total)})", now) to order
    }

    /**
     * Vuelven los puntos usados y se quitan los ganados. Si el saldo no alcanza para quitarlos, lo que falta
     * se resta del reembolso: 100 puntos = $1
     */
    fun terms(state: DemoState, order: DemoOrder, now: Instant): Cancellation {
        val minutes = catalog.rates.cancellationMinutes
        val limit = order.startsAt?.minus(Duration.ofMinutes(minutes.toLong()))
        val reason = when {
            order.cancelled -> "Esta compra ya está cancelada"
            limit == null -> "El pedido ya se entregó: la compra no se puede cancelar".takeIf { order.over(now) }
            limit <= now -> "Solo se puede cancelar hasta $minutes minutos antes de la función"
            else -> null
        }
        val returned = order.quote.points.used
        val revoked = minOf(order.pointsEarned, state.balance + returned)
        val missing = order.pointsEarned - revoked
        return Cancellation(
            allowed = reason == null, reason = reason, deadline = limit, minutesBefore = minutes,
            refund = dollars((cents(order.quote.total) - missing).coerceAtLeast(0)),
            pointsReturned = returned, pointsRemoved = revoked, pointsMissing = missing, missingValue = dollars(missing),
        )
    }

    fun cancel(state: DemoState, order: DemoOrder, now: Instant): DemoState {
        val terms = terms(state, order, now)
        terms.reason?.let { throw rejected(it, "TOO_LATE") }
        return state.replace(order.copy(refund = terms.refund))
            .move(PointsKind.RETURNED, terms.pointsReturned, "Puntos devueltos por una compra cancelada", now)
            .move(PointsKind.REVOKED, terms.pointsRemoved, "Puntos ganados en una compra cancelada", now)
    }

    fun redeem(state: DemoState, reward: DemoReward, now: Instant): DemoState {
        fun no(reason: String): Nothing = throw rejected(reason, "CANNOT_REDEEM", 400)
        if (state.balance < reward.points) no("Puntos insuficientes. Tienes ${state.balance}, necesitas ${reward.points}")
        if (state.redemptions.count { it.reward.id == reward.id } >= reward.limit) no("Has alcanzado el límite de ${reward.limit} canjes para esta recompensa")
        val redemption = Redemption(
            code(REWARD_CODE, 8), RewardInfo(reward.id, reward.name, reward.image), now, now.plus(Duration.ofDays(reward.validDays.toLong())),
        )
        return state.copy(redemptions = listOf(redemption) + state.redemptions)
            .move(PointsKind.USED, reward.points, "Canje de recompensa: ${reward.name}", now)
    }

    private fun code(letters: String, length: Int) = String(CharArray(length) { letters[Random.nextInt(letters.length)] })

    private companion object {
        // Sin 0, O, 1, I ni L: se confunden al leerlos
        const val TICKET_CODE = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
        const val REWARD_CODE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
    }
}
