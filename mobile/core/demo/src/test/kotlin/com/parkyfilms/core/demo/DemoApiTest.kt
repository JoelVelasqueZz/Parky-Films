package com.parkyfilms.core.demo

import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.model.*
import java.io.File
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class DemoApiTest {
    @get:Rule val folder = TemporaryFolder()
    private var now = Instant.parse("2027-01-04T20:00:00Z")
    private fun open(name: String = "demo") = DemoApi({ File("src/main/assets/demo.json").readText() }, File(folder.root, "$name.json"), bankTime = 0) { now }
    private val api by lazy { open() }
    private val customer = Customer("Elena", "elena@example.com")

    private suspend fun fails(code: String, block: suspend () -> Unit) {
        try { block() } catch (e: ApiException) { assertEquals(code, e.code); return }
        fail("Tenía que fallar con $code")
    }

    private suspend fun evening() = api.showtimes().first { it.startsAt > now.atCinema().plusHours(3) && it.format == "2D" }

    private suspend fun hold(show: Showtime, count: Int = 2): Hold =
        api.reserve(HoldRequest(show.id, api.seats(show.id).filter { it.available }.take(count).map { SeatRequest(it.id, TicketType.ADULT) }))

    private suspend fun pay(hold: Hold, card: String, key: String = card): Payment {
        val quote = api.quote(Purchase(hold.id))
        return api.pay(PaymentRequest(key, PaymentMethod.CARD, card, quote.total, customer, holdId = hold.id))
    }

    @Test fun `al abrirla ya hay una historia que contar`() = runTest {
        assertEquals("Elena Torres", api.verify().user.name)
        assertEquals(1, api.tickets().size)
        assertEquals("reparto", api.level().current)
        // El regalo se muestra el año en que se dio: el de diciembre ya no sale en enero
        assertNull(api.level().gift)
        assertTrue("${api.points()}", api.points().current in 200..600)
        assertEquals(setOf(OrderState.COMPLETED, OrderState.CANCELLED), api.orders("entradas", 1, 20).data.map { it.state }.toSet())
        // El pedido de hoy, y los snacks de la entrada de mañana
        assertEquals(2, api.barOrders().count { it.state == BarOrderState.PAID && it.qr != null })
        assertEquals(1, api.redemptions().count { it.active(now) })
        assertEquals(1, api.myReviews(1, 10).data.size)
        // El historial cuadra con el saldo, de la primera a la última línea
        val moves = api.pointsHistory(1, 100).data.reversed()
        var balance = 0
        for (move in moves) { balance += if (move.kind.adds) move.points else -move.points; assertEquals(balance, move.balance) }
        assertEquals(api.points().current, balance)
    }

    @Test fun `abre bien cualquier día y a cualquier hora`() = runTest {
        for (day in 0L..370) {
            now = LocalDate.of(2027, 1, 1).plusDays(day).atTime((day % 24).toInt(), 30).atZone(CINEMA_ZONE).toInstant()
            val demo = open("d$day")
            assertEquals(1, demo.tickets().size)
            val shows = demo.showtimes()
            assertTrue(shows.size > 200)
            assertTrue(shows.all { it.startsAt > now.atCinema() && it.seatsLeft >= 0 })
            assertTrue(shows.count { it.soldOut } < shows.size / 20)
            assertEquals(demo.movies().map { it.id }.toSet(), shows.map { it.movieId }.toSet())
        }
    }

    @Test fun `el regalo de cumpleaños de este año se ve`() = runTest {
        now = Instant.parse("2027-06-10T15:00:00Z")
        assertEquals(200, api.level().gift)
    }

    @Test fun `un estreno que ya pasó no conserva la fecha`() = runTest {
        assertTrue(api.upcoming().any { it.releaseDate != null })
        now = Instant.parse("2030-01-01T12:00:00Z")
        assertTrue(api.upcoming().all { it.releaseDate == null })
    }

    @Test fun `comprar guarda la entrada, los puntos y los asientos, también al reabrir`() = runTest {
        val show = evening()
        val before = api.points().current
        val hold = hold(show)
        val paid = pay(hold, "aprobada")
        assertEquals(PaymentState.APPROVED, paid.state)
        assertNull(paid.receiptTo)
        assertEquals(before + paid.pointsEarned, api.points().current)
        assertNull(api.currentHold().data)
        // Repetir el envío con la misma clave no cobra otra vez
        assertEquals(paid, api.pay(PaymentRequest("aprobada", PaymentMethod.CARD, "aprobada", paid.total, customer, holdId = hold.id)))

        val again = open()
        assertEquals(2, again.tickets().size)
        val ticket = again.tickets().first { it.orderId == paid.orderId }
        assertEquals(hold.seats.map { it.name }, ticket.seats)
        assertTrue(Regex("PF-T1:[2-9A-HJKMNP-Z]{10}").matches(ticket.qrContent))
        assertTrue(again.seats(show.id).filter { seat -> seat.id in hold.seats.map { it.seatId } }.all { it.sold })
        assertEquals(show.seatsLeft - 2, again.showtimes().first { it.id == show.id }.seatsLeft)
        assertEquals(paid.total, again.order(paid.orderId!!).total, 0.0)
    }

    @Test fun `una tarjeta rechazada no cobra y deja los asientos apartados`() = runTest {
        val hold = hold(evening())
        assertEquals(PaymentState.REJECTED, pay(hold, "rechazada").state)
        assertEquals(PaymentState.NO_RESPONSE, pay(hold, "sin_respuesta").state)
        assertEquals(hold.id, api.currentHold().data?.id)
        assertEquals(1, api.tickets().size)
        assertEquals(PaymentState.APPROVED, pay(hold, "aprobada").state)
    }

    @Test fun `no se vende lo que no se puede vender`() = runTest {
        val show = evening()
        val sold = api.seats(show.id).first { it.sold }
        fails("SEATS_TAKEN") { api.reserve(HoldRequest(show.id, listOf(SeatRequest(sold.id, TicketType.ADULT)))) }
        fails("TOO_MANY_SEATS") { hold(show, 11) }
        val adults = api.showtimes().first { api.showtime(it.id).adultsOnly }
        fails("CHILD_NOT_ALLOWED") { api.reserve(HoldRequest(adults.id, listOf(SeatRequest(api.seats(adults.id).first { it.available }.id, TicketType.CHILD)))) }

        val hold = hold(show)
        fails("PRICE_CHANGED") { api.pay(PaymentRequest("x", PaymentMethod.CARD, "aprobada", 1.0, customer, holdId = hold.id)) }
        now = now.plus(Duration.ofMinutes(11))
        assertNull(api.currentHold().data)
        fails("HOLD_EXPIRED") { api.quote(Purchase(hold.id)) }
    }

    @Test fun `cancelar libera los asientos y deshace los puntos`() = runTest {
        val show = evening()
        val before = api.points().current
        val paid = pay(hold(show), "aprobada")
        val terms = api.cancellation(paid.orderId!!)
        assertTrue(terms.allowed)
        assertEquals(paid.total, terms.refund, 0.0)
        fails("REFUND_CHANGED") { api.cancel(paid.orderId!!, CancelRequest(0.5)) }
        api.cancel(paid.orderId!!, CancelRequest(terms.refund))
        assertEquals(before, api.points().current)
        assertEquals(show.seatsLeft, api.showtimes().first { it.id == show.id }.seatsLeft)
        assertEquals(OrderState.CANCELLED, api.order(paid.orderId!!).state)
        assertFalse(api.cancellation(paid.orderId!!).allowed)

        val late = pay(hold(show), "aprobada", "otra")
        now = show.startsAt.atZone(CINEMA_ZONE).toInstant().minus(Duration.ofMinutes(59))
        fails("TOO_LATE") { api.cancel(late.orderId!!, CancelRequest(late.total)) }
    }

    @Test fun `solo reseña quien ya vio la película`() = runTest {
        val upcoming = api.tickets().single()
        val movie = api.movies().first { it.title == upcoming.movieTitle }
        assertEquals(ReviewPermission.NOT_SEEN, api.reviews(movie.id, 1, 5).data.permission)
        fails("REVIEW_NOT_ALLOWED") { api.publishReview(NewReview(Review.MOVIE, movie.id, "Antes de verla", "No debería poder", 5)) }
        now = upcoming.startsAt.plus(Duration.ofHours(4))
        val count = api.reviews(movie.id, 1, 5).data.stats.count
        api.publishReview(NewReview(Review.MOVIE, movie.id, "Ya la vi", "Muy buena de principio a fin", 4))
        val after = api.reviews(movie.id, 1, 5).data
        assertEquals(count + 1 to ReviewPermission.DONE, after.stats.count to after.permission)

        val other = after.reviews.first { it.authorId != 1 }
        assertEquals(other.likes + 1, api.react(other.id, ReactionRequest(Reaction.LIKE)).stats.likes)
        assertEquals("removed", api.react(other.id, ReactionRequest(Reaction.LIKE)).action)
        api.reply(other.id, ReplyRequest("De acuerdo"))
        assertEquals(other.replies + 1, api.replies(other.id, 1, 50).data.size)
    }

    @Test fun `canjear descuenta los puntos y da un código`() = runTest {
        val before = api.points().current
        val reward = api.rewards().minBy { it.points }
        val done = api.redeem(reward.id)
        assertEquals(before - reward.points, api.points().current)
        assertEquals(done.code, api.redemptions().first().code)
        fails("CANNOT_REDEEM") { api.redeem(api.rewards().maxBy { it.points }.id) }
    }

    @Test fun `las preferencias y los datos se guardan`() = runTest {
        api.savePreferences(PreferencesUpdate(genres = listOf("Terror"), format = ""))
        assertEquals(Tastes(listOf("Terror")), api.account().tastes)
        assertEquals("Terror", api.recommendations().first().genre)
        api.updateAccount(AccountUpdate("Paz", "0990000000", "", "", ""))
        api.updateUser(1, UserUpdate("Cami"))
        open().run { assertEquals("Paz" to "Cami", account().lastName to verify().user.name) }
        fails("NOT_IN_DEMO") { api.todayShows() }
    }

    @Test fun `un archivo dañado empieza de nuevo en vez de impedir que abra`() = runTest {
        File(folder.root, "roto.json").writeText("{ a medias")
        assertEquals(1, open("roto").tickets().size)
    }
}
