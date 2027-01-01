package com.parkyfilms.core.demo

import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.model.*
import java.time.LocalDate
import java.time.LocalTime

/** Una entrada por cobrar, con el precio de su asiento */
internal data class PricedSeat(val name: String, val vip: Boolean, val type: TicketType, val price: Double)

/**
 * Las mismas cuentas que hace el servidor (`quote.service.js` y `promotions.rules.js`), siempre en centavos.
 * `PricingTest` las compara con compras hechas en la API real.
 */
internal class DemoPricing(private val catalog: DemoCatalog) {
    private val rates = catalog.rates
    private val promotions = catalog.data.promotions.associateBy { it.key }

    private data class Ticket(val full: Int, val fare: Int)
    private class Line(val product: Product, val quantity: Int, val size: ProductOption?, val extras: List<ProductOption>, val notes: String?) {
        /** Precio de lista, y con el descuento propio de los combos. Ninguno cuenta los extras */
        val full = cents(size?.price ?: product.price)
        val price = if (size != null) full else cents(product.finalPrice)
        val normal = (price + extras.sumOf { cents(it.price) }) * quantity
        val savings = mutableMapOf<String, Int>()
    }

    fun fare(seatPrice: Double, type: TicketType): Double = ticketPrice(seatPrice, type, rates)

    /** Las promociones de entradas que le tocan a una función */
    fun offers(date: LocalDate, time: LocalTime, format: String): List<DemoPromotion> {
        val weekday = date.dayOfWeek.value
        return listOfNotNull(
            "martes_cine".takeIf { weekday == catalog.prices.cheapDay && format == "2D" },
            "matine".takeIf { weekday <= FRIDAY && time < MATINEE_ENDS },
            "domingo_familia".takeIf { weekday == SUNDAY },
        ).mapNotNull(promotions::get)
    }

    /** Si todavía sirve hoy: es uno de sus días y no ha pasado su hora */
    fun worksNow(promotion: DemoPromotion, today: LocalDate, now: LocalTime): Boolean =
        promotion.days?.contains(today.dayOfWeek.value) != false && (promotion.key != "matine" || now < MATINEE_ENDS)

    fun quote(showtime: HeldShowtime?, seats: List<PricedSeat>, cart: List<CartLine>, points: Int, balance: Int, pickup: LocalDate): Quote {
        if (seats.isEmpty() && cart.isEmpty()) throw rejected("La compra está vacía", "EMPTY_PURCHASE")
        val tickets = seats.map { Ticket(cents(it.price), cents(fare(it.price, it.type))) }
        val (promotion, prices) = if (showtime == null) null to emptyList() else bestPrices(tickets, offers(showtime.date, showtime.time, showtime.format))
        val lines = cart.map(::line)
        applyBarPromotions(lines, seats.size, showtime?.date ?: pickup)

        val ticketSaving = tickets.sumOf { it.fare } - prices.sum()
        val savings = linkedMapOf<String, Int>()
        if (promotion != null && ticketSaving > 0) savings[promotion] = ticketSaving
        for (line in lines) for ((key, saving) in line.savings) savings.merge(key, saving, Int::plus)

        val subtotal = prices.sum() + lines.sumOf { it.normal - it.savings.values.sum() }
        val service = percent(subtotal, rates.servicePercent)
        val taxes = percent(subtotal + service, rates.taxPercent)
        val full = subtotal + service + taxes
        // 100 puntos = $1: un punto descuenta un centavo del total
        val max = minOf(balance, full)
        if (points > max) throw rejected(if (points > balance) "Puntos insuficientes. Tienes $balance" else "Para esta compra puedes usar hasta $max puntos", "TOO_MANY_POINTS")
        val total = full - points
        return Quote(
            showtime = showtime,
            tickets = seats.mapIndexed { i, seat -> QuotedTicket(seat.name, seat.vip, seat.type, dollars(prices[i]), dollars(tickets[i].fare)) },
            products = lines.map {
                QuotedProduct(it.product.id, it.product.name, it.product.image, it.quantity, it.size, it.extras, it.notes, dollars(it.normal - it.savings.values.sum()), dollars(it.normal))
            },
            subtotal = dollars(subtotal), serviceFee = dollars(service), taxes = dollars(taxes), totalBeforeDiscount = dollars(full),
            points = QuotedPoints(balance, max, points, dollars(points), total * rates.pointsPerDollar / 100, dollars(max)),
            total = dollars(total),
            needsBilling = total > BILLING_LIMIT,
            savings = savings.map { (key, saving) -> Saving(promotions.getValue(key).name, dollars(saving)) },
        )
    }

    /** Una sola promoción para todas las entradas: la que más ahorra. Una tarifa reducida nunca se pierde por ella */
    private fun bestPrices(tickets: List<Ticket>, offers: List<DemoPromotion>): Pair<String?, List<Int>> {
        var best: Pair<String?, List<Int>> = null to tickets.map { it.fare }
        for (offer in offers) {
            val prices = when (offer.key) {
                "martes_cine" -> tickets.map { percentOff(it.full, catalog.prices.cheapDayPercent) }
                "matine" -> tickets.map { percentOff(it.full, 20) }
                else -> {
                    // De cada cuatro, la más barata es gratis. Las demás conservan su tarifa
                    val free = tickets.indices.sortedBy { tickets[it].fare }.take(tickets.size / 4)
                    tickets.mapIndexed { i, ticket -> if (i in free) 0 else ticket.fare }
                }
            }.mapIndexed { i, price -> minOf(price, tickets[i].fare) }
            if (prices.sum() < best.second.sum()) best = offer.key to prices
        }
        return best
    }

    private fun line(item: CartLine): Line {
        val product = catalog.data.products.find { it.id == item.productId } ?: throw rejected("Un producto ya no está disponible", "PRODUCT_UNAVAILABLE")
        val size = product.sizes.find { it.id == item.sizeId }
        if (size == null && product.sizes.isNotEmpty()) throw rejected("Elige un tamaño disponible para ${product.name}", "PRODUCT_UNAVAILABLE")
        return Line(product, item.quantity, size, product.extras.filter { it.id in item.extraIds }, item.notes.ifBlank { null })
    }

    /** Cada unidad lleva un solo descuento, empezando por las más caras */
    private fun applyBarPromotions(lines: List<Line>, tickets: Int, day: LocalDate) {
        fun units(matches: (Line) -> Boolean) = lines.filter(matches).flatMap { line -> List(line.quantity) { line } }.sortedByDescending { it.price }
        fun save(line: Line, key: String, offer: Int) { if (offer < line.price) line.savings.merge(key, line.price - offer, Int::plus) }

        var duos = tickets / 2
        for (line in units { it.product.combo }) {
            if (duos > 0 && line.product.id == promotions["noche_dos"]?.productId) {
                duos--
                save(line, "noche_dos", percentOff(line.full, 25))
            } else if (tickets > 0 && "combo_entrada" in promotions) save(line, "combo_entrada", percentOff(line.full, 10))
        }
        if (day.dayOfWeek.value == WEDNESDAY && "miercoles_canguil" in promotions) {
            units { !it.product.combo && it.product.category.lowercase() in POPCORN }
                .forEachIndexed { i, line -> if (i % 2 == 1) save(line, "miercoles_canguil", percentOff(line.full, 50)) }
        }
    }

    private companion object {
        val MATINEE_ENDS: LocalTime = LocalTime.of(14, 0)
        val POPCORN = setOf("canguil", "palomitas")
        const val WEDNESDAY = 3
        const val FRIDAY = 5
        const val SUNDAY = 7
        const val BILLING_LIMIT = 5000
    }
}

internal fun cents(amount: Double): Int = Math.round(amount * 100).toInt()
internal fun dollars(cents: Int): Double = cents / 100.0
private fun percent(cents: Int, percent: Double): Int = Math.round(cents * percent / 100).toInt()
private fun percentOff(cents: Int, percent: Int): Int = Math.round(cents * (100 - percent) / 100.0).toInt()

/** El «no» del servidor, con el motivo ya escrito para la persona */
internal fun rejected(message: String, code: String, status: Int = 409) = ApiException(status, code, message)
