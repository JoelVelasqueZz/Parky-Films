package com.parkyfilms.app

import com.parkyfilms.core.model.*
import java.time.LocalTime
import kotlinx.coroutines.CompletableDeferred

/** El servidor con una función, su sala y sus precios */
open class BookingApi : PurchaseApi() {
    var rating = "12+"
    var started = false
    var taken = setOf<Int>()
    var available = 250
    var needsBilling = false
    var termsAccepted = true
    var savedCards = emptyList<SavedCard>()
    var savedBilling: Billing? = null
    val quotes = mutableListOf<Purchase>()
    val log = mutableListOf<String>()
    var gate: CompletableDeferred<Unit>? = null

    override suspend fun showtime(id: String) = answer(
        ShowtimeDetail(id, 1, "Duna", null, TODAY, LocalTime.of(19, 50), "Sala 4", 5.5, "2D", "doblada", rating, started),
    )
    override suspend fun seats(showtimeId: String) = answer(
        (1..12).map { Seat(it, if (it <= 6) "A" else "B", (it - 1) % 6 + 1, vip = it > 6, sold = it in taken, price = if (it > 6) 8.25 else 5.5) },
    )
    override suspend fun rates() = Rates()
    override suspend fun checkoutOptions() = answer(CheckoutOptions(listOf(TestCard("aprobada", "Aprobada", ""), TestCard("rechazada", "Rechazada", ""))))
    var accountGate: CompletableDeferred<Unit>? = null
    override suspend fun account(): Account { accountGate?.await(); return answer(Account(cards = savedCards, billing = savedBilling, termsAccepted = termsAccepted)) }
    override suspend fun legal() = answer(Legal("v2", "", LegalText("", emptyList()), LegalText("", emptyList())))
    override suspend fun acceptTerms(body: TermsAcceptance) { log += "terminos ${body.version}"; termsAccepted = true }
    override suspend fun quote(body: Purchase): Quote {
        quotes += body
        val before = 11.0 + body.products.sumOf { it.quantity * 4.5 }
        val max = minOf(available, (before * 100).toInt())
        return answer(Quote(null, emptyList(), emptyList(), before, 0.0, 0.0, before, QuotedPoints(available, max, body.points, body.points / 100.0, 10), before - body.points / 100.0, needsBilling))
    }
    override suspend fun pay(body: PaymentRequest): Payment { log += "pago"; gate?.await(); return super.pay(body) }
    override suspend fun release(holdId: String) { gate?.await(); super.release(holdId) }
    override suspend fun reserve(body: HoldRequest): Hold { gate?.await(); return super.reserve(body) }
}
