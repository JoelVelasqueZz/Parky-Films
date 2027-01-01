@file:UseSerializers(DateSerializer::class, TimeSerializer::class)

package com.parkyfilms.core.demo

import com.parkyfilms.core.data.network.ParkyJson
import com.parkyfilms.core.model.*
import java.io.File
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.UseSerializers
import org.junit.Assert.assertEquals
import org.junit.Test

internal val CATALOG = DemoCatalog(File("src/main/assets/demo.json").readText())

/** `compras.json` son compras hechas en la API real por `exportar.mjs`: aquí tienen que dar lo mismo, centavo a centavo */
class PricingTest {
    @Serializable private data class Cases(@SerialName("cuentas") val quotes: List<Case>, @SerialName("recorrido") val journey: Journey)
    @Serializable private data class Case(
        @SerialName("funcion") val show: CaseShow? = null, @SerialName("retiro") val pickup: LocalDate? = null, @SerialName("asientos") val seats: List<CaseSeat>,
        @SerialName("productos") val products: List<CartLine>, @SerialName("puntos") val points: Int, @SerialName("disponibles") val balance: Int, @SerialName("esperado") val expected: Result,
    )
    @Serializable private data class CaseShow(@SerialName("fecha") val date: LocalDate, @SerialName("hora") val time: LocalTime, @SerialName("formato") val format: String, @SerialName("precio") val price: Double)
    @Serializable private data class CaseSeat(val vip: Boolean, @SerialName("tipo") val type: TicketType)
    @Serializable private data class Result(
        @SerialName("entradas") val tickets: List<Ticket>, @SerialName("productos") val products: List<Line>, @SerialName("promociones") val savings: List<Saving>,
        val subtotal: Double, @SerialName("cargoServicio") val service: Double, @SerialName("impuestos") val taxes: Double, @SerialName("totalSinDescuento") val full: Double,
        val total: Double, @SerialName("pideFacturacion") val billing: Boolean, @SerialName("maximo") val max: Int, @SerialName("porGanar") val toEarn: Int,
    )
    @Serializable private data class Ticket(@SerialName("precio") val price: Double, @SerialName("precioNormal") val normal: Double)
    @Serializable private data class Line(val subtotal: Double, @SerialName("subtotalNormal") val normal: Double)
    @Serializable private data class Journey(
        @SerialName("inicial") val start: Int, @SerialName("retiro") val pickup: LocalDate, @SerialName("compras") val sales: List<Sale>, @SerialName("cancelaciones") val refunds: List<Refund>,
    )
    @Serializable private data class Sale(@SerialName("productos") val products: List<CartLine>, @SerialName("puntos") val points: Int, val total: Double, @SerialName("ganados") val earned: Int, @SerialName("saldo") val balance: Int)
    @Serializable private data class Refund(
        @SerialName("compra") val sale: Int, @SerialName("reembolso") val refund: Double, @SerialName("puntosDevueltos") val returned: Int, @SerialName("puntosRetirados") val removed: Int,
        @SerialName("puntosFaltantes") val missing: Int, @SerialName("valorFaltantes") val missingValue: Double, @SerialName("saldo") val balance: Int,
    )

    private val cases = ParkyJson.decodeFromString<Cases>(File("src/test/resources/compras.json").readText())
    private val cinema = DemoCinema(CATALOG)

    @Test fun `cada compra cuesta lo mismo que en la API`() {
        for (case in cases.quotes) {
            val show = case.show?.let { HeldShowtime("", it.date, it.time, "", it.format, null, 0, "") }
            val seats = case.seats.map { seat ->
                val price = case.show!!.price
                PricedSeat("", seat.vip, seat.type, if (seat.vip) Math.round(price * CATALOG.prices.vipMultiplier * 100) / 100.0 else price)
            }
            val q = cinema.pricing.quote(show, seats, case.products, case.points, case.balance, case.pickup ?: LocalDate.EPOCH)
            val got = Result(
                q.tickets.map { Ticket(it.price, it.normalPrice) }.sortedWith(compareBy({ it.normal }, { it.price })), q.products.map { Line(it.subtotal, it.normalSubtotal) }, q.savings,
                q.subtotal, q.serviceFee, q.taxes, q.totalBeforeDiscount, q.total, q.needsBilling, q.points.max, q.points.toEarn,
            )
            assertEquals("${case.show ?: case.pickup}", case.expected, got)
        }
        // Que la comparación cubra todas las promociones
        assertEquals(CATALOG.data.promotions.map { it.name }.toSet(), cases.quotes.flatMap { it.expected.savings }.map { it.name }.toSet())
    }

    @Test fun `gastar los puntos ganados y cancelar devuelve lo mismo que la API`() {
        val now = Instant.parse("2027-01-01T15:00:00Z")
        val (start, pickup, sales, refunds) = cases.journey
        var state = DemoState(now, User(1, "", ""), Account()).move(PointsKind.EARNED, start, "", now)
        val orders = sales.map { sale ->
            val quote = cinema.pricing.quote(null, emptyList(), sale.products, sale.points, state.balance, pickup)
            val (next, order) = cinema.sell(state, quote, null, "", now, pickup)
            state = next
            assertEquals(Triple(sale.total, sale.earned, sale.balance), Triple(quote.total, order.pointsEarned, state.balance))
            order
        }
        for (expected in refunds) {
            val terms = cinema.terms(state, orders[expected.sale], now)
            state = cinema.cancel(state, orders[expected.sale], now)
            assertEquals(expected, Refund(expected.sale, terms.refund, terms.pointsReturned, terms.pointsRemoved, terms.pointsMissing, terms.missingValue, state.balance))
        }
    }
}
