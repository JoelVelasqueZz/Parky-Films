package com.parkyfilms.core.data

import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.network.toFailure
import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.dataStoreIn
import com.parkyfilms.core.model.BarOrderState
import com.parkyfilms.core.model.CheckResult
import com.parkyfilms.core.model.CodeRequest
import com.parkyfilms.core.model.Customer
import com.parkyfilms.core.model.HoldRequest
import com.parkyfilms.core.model.LoginRequest
import com.parkyfilms.core.model.OrderState
import com.parkyfilms.core.model.PaymentMethod
import com.parkyfilms.core.model.PaymentRequest
import com.parkyfilms.core.model.PaymentState
import com.parkyfilms.core.model.PointsKind
import com.parkyfilms.core.model.Purchase
import com.parkyfilms.core.model.Reaction
import com.parkyfilms.core.model.ReviewPermission
import com.parkyfilms.core.model.TermsAcceptance
import com.parkyfilms.core.model.TicketType
import java.io.IOException
import java.time.Instant
import java.time.LocalTime
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer
import mockwebserver3.SocketEffect
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test

class ParkyApiTest {
    private val server = MockWebServer()
    private lateinit var session: SessionStore
    private lateinit var api: ParkyApi

    @Before fun start() {
        server.start()
        session = SessionStore(dataStoreIn(tempFile(), testScope()), ReversingCipher, testScope())
        api = server.api(session)
    }

    @After fun stop() = server.close()

    private fun respond(name: String, status: Int = 200) = server.enqueue(json(fixture(name), status))

    private suspend fun failureOf(call: suspend () -> Unit): Failure =
        try { call(); fail("Se esperaba un fallo"); error("") } catch (e: Exception) { e.toFailure() }

    @Test fun `lee la cartelera real`() = runBlocking {
        respond("movies"); respond("functions"); respond("soon")
        val movie = api.movies().first()
        assertEquals("Duna: Parte Tres", movie.title)
        assertEquals(150, movie.minutes)
        val showtime = api.showtimes().first()
        assertEquals(LocalTime.of(11, 0), showtime.time)
        assertEquals(5.5, showtime.price, 0.0)
        assertEquals(4, api.upcoming().first().cast.size)
    }

    @Test fun `lee la compra real`() = runBlocking {
        respond("hold"); respond("quote"); respond("payment-approved", 201)
        val hold = api.reserve(HoldRequest("f", emptyList()))
        assertEquals(TicketType.CHILD, hold.seats[1].type)
        assertEquals(600, hold.expiresAt.epochSecond - hold.serverTime.epochSecond)
        val quote = api.quote(Purchase())
        assertEquals(14.01, quote.total, 0.0)
        assertEquals(listOf(5.5 to 5.5, 4.13 to 3.85), quote.tickets.map { it.normalPrice to it.price })
        assertEquals(0.28, quote.savings.single().amount, 0.0)
        assertEquals("Agua", quote.products.single().name)
        val payment = api.pay(request())
        assertEquals(PaymentState.APPROVED, payment.state)
        assertEquals("ana@cine.test", payment.receiptTo)
    }

    @Test fun `lee el nivel, las recompensas, los canjes y los movimientos`() = runBlocking {
        for (name in listOf("level", "rewards", "redeemed", "redemptions", "points-history")) respond(name)
        val level = api.level()
        assertEquals("extra" to 5, level.current to level.next?.missing)
        assertEquals(listOf(100, 200, 300), level.levels.map { it.gift })
        assertEquals(listOf(200, 300, 800), api.rewards().map { it.points })
        val redeemed = api.redeem(2)
        val saved = api.redemptions().single()
        assertEquals(redeemed.code, saved.code)
        assertEquals("Combo de dulces" to 2, saved.reward.name to saved.reward.id)
        assertEquals(false, saved.used)
        val moves = api.pointsHistory(1, 3)
        assertEquals(PointsKind.USED to 200, moves.data.first().let { it.kind to it.points })
        assertEquals(true, moves.pagination.hasMore)
    }

    @Test fun `lee las promociones, con y sin días`() = runBlocking {
        respond("promotions")
        val (matinee, duo) = api.promotions()
        assertEquals(listOf(1, 2, 3, 4, 5), matinee.days)
        assertEquals(listOf(false, true), listOf(matinee, duo).map { it.forSnacks })
        assertEquals(null, duo.days)
    }

    @Test fun `lee favoritas, reseñas y respuestas`() = runBlocking {
        for (name in listOf("reviews", "my-reviews", "replies", "favorites")) respond(name)
        val page = api.reviews(1, 1, 2)
        assertEquals(ReviewPermission.DONE, page.data.permission)
        assertEquals(4 to 4.3, page.data.stats.count to page.data.stats.average)
        assertEquals(listOf(2, 1, 1, 0, 0), page.data.stats.stars.all)
        assertEquals(listOf(null, Reaction.LIKE), page.data.reviews.map { it.reaction })
        assertTrue(page.pagination.more)
        assertEquals("Avengers: Doomsday", api.myReviews(1, 1).data.single().movie)
        assertEquals("Admin Local", api.replies(1, 1, 50).data.single().author)
        assertEquals(listOf(13, 16), api.favorites().map { it.movieId })
    }

    @Test fun `lee lo que responde la puerta`() = runBlocking {
        respond("ticket-check"); respond("ticket-check-used"); respond("today")
        val check = api.validateTicket(CodeRequest("PF-T1:X"))
        assertEquals(CheckResult.VALID, check.result)
        assertEquals(2, check.people)
        assertEquals(mapOf(TicketType.ADULT to 1, TicketType.CHILD to 1), check.types)
        assertEquals("Sala 1", check.show?.room)
        val again = api.validateTicket(CodeRequest("PF-T1:X"))
        assertEquals(CheckResult.USED, again.result)
        assertEquals(Instant.parse("2026-12-31T15:20:45.892Z"), again.usedAt)
        assertEquals(2, api.todayShows().size)
    }

    @Test fun `un resultado desconocido en la puerta nunca deja pasar`() = runBlocking {
        server.enqueue(json("""{"data":{"resultado":"otra_cosa"}}"""))
        assertEquals(CheckResult.FAKE, api.validateTicket(CodeRequest("X")).result)
    }

    @Test fun `lee las compras y las entradas reales`() = runBlocking {
        respond("orders"); respond("order"); respond("tickets"); respond("cancellation"); respond("bar-mine")
        val page = api.orders("entradas", 1, 20)
        assertEquals(2, page.data.size)
        assertEquals(false, page.pagination.hasMore)
        val order = api.order("x")
        assertEquals(OrderState.COMPLETED, order.state)
        assertEquals(listOf("C10", "D1"), order.tickets.flatMap { it.seats })
        assertEquals(BarOrderState.PAID, order.barOrder?.state)
        assertEquals("Martes de cine", order.savings.single().name)
        assertEquals("PF-T1:ZPZ23KS5FH", api.tickets().single().qrContent)
        assertEquals(14.32, api.cancellation("x").refund, 0.0)
        assertEquals(4, api.barOrders().size)
    }

    @Test fun `lee la cuenta, los legales y los snacks reales`() = runBlocking {
        respond("login"); respond("account"); respond("legal"); respond("bar"); respond("tarifas")
        assertEquals("Cliente Demo", api.login(LoginRequest("a", "b", true)).user.name)
        assertEquals(false, api.account().termsAccepted)
        assertEquals("Tengo 15 años o más", api.legal().ageStatement)
        assertTrue(api.products().any { it.combo })
        assertEquals(75, api.rates().childPercent)
    }

    @Test fun `sin reserva vigente responde vacío`() = runBlocking {
        server.enqueue(json("""{"data":null}"""))
        assertNull(api.currentHold().data)
    }

    @Test fun `un rechazo conserva el código, el motivo y los campos`() = runBlocking {
        respond("support-error", 400)
        val failure = failureOf { api.tickets() } as Failure.Rejected
        assertEquals("INVALID_DATA", failure.code)
        assertEquals("Escribe un correo válido", failure.fields["correo"])
    }

    @Test fun `un fallo interno no muestra detalles del servidor`() = runBlocking {
        server.enqueue(json("""{"code":"INTERNAL_ERROR","error":"relation x does not exist"}""", 500))
        assertEquals(Failure.Server, failureOf { api.movies() })
        server.enqueue(json("<html>Bad gateway</html>", 502))
        assertEquals(Failure.Server, failureOf { api.movies() })
    }

    @Test fun `sin servidor es un fallo de conexión`() = runBlocking {
        server.close()
        assertEquals(Failure.Offline, failureOf { api.movies() })
    }

    @Test fun `si el servidor cerró la conexión quieta, una consulta se repite sola`() = runBlocking {
        server.enqueue(json(fixture("movies")).newBuilder().onResponseEnd(SocketEffect.CloseSocket()).build())
        server.enqueue(MockResponse.Builder().onRequestStart(SocketEffect.CloseSocket()).build())
        respond("movies")
        api.movies()
        assertEquals(3, api.movies().size)
    }

    @Test fun `un envío que se corta no se repite solo`() = runBlocking {
        respond("movies")
        api.movies()
        server.enqueue(MockResponse.Builder().onResponseStart(SocketEffect.CloseSocket()).build())
        respond("payment-approved", 201)
        assertEquals(Failure.Offline, failureOf { api.pay(request()) })
        assertEquals(2, server.requestCount)
    }

    @Test fun `tampoco se repiten los envíos sin cuerpo, como canjear, entregar o borrar`() = runBlocking {
        for (send in listOf<suspend () -> Any>({ api.redeem(2) }, { api.useReward("8EWAYP0T") }, { api.removeReview(5) })) {
            respond("movies")
            api.movies()
            val before = server.requestCount
            // Con una conexión ya usada, que es cuando OkHttp repite
            server.enqueue(MockResponse.Builder().onResponseStart(SocketEffect.CloseSocket()).build())
            assertEquals(Failure.Offline, failureOf { send() })
            assertEquals(before + 1, server.requestCount)
        }
    }

    @Test fun `una respuesta que no se entiende es un fallo del servidor`() = runBlocking {
        server.enqueue(json("""{"data":{"no":"es una lista"}}"""))
        assertEquals(Failure.Server, failureOf { api.movies() })
    }

    @Test fun `solo lleva la sesión si hay una`() = runBlocking {
        respond("movies"); respond("movies")
        api.movies()
        assertNull(server.takeRequest().headers["Authorization"])
        session.signIn(ANA, "abc")
        api.movies()
        assertEquals("Bearer abc", server.takeRequest().headers["Authorization"])
    }

    @Test fun `una contraseña equivocada no cierra la sesión`() = runBlocking {
        session.signIn(ANA, "abc")
        for (code in listOf("WRONG_PASSWORD", "INVALID_CREDENTIALS")) {
            server.enqueue(json("""{"code":"$code","error":"No"}""", 401))
            failureOf { api.account() }
            assertTrue(session.current() is SessionState.SignedIn)
        }
    }

    @Test fun `una sesión vencida o cerrada en otro lado sí la cierra`() = runBlocking {
        for (code in listOf("NO_TOKEN", "INVALID_TOKEN", "SESSION_CLOSED")) {
            session.signIn(ANA, "abc")
            server.enqueue(json("""{"code":"$code","error":"No"}""", 401))
            val failure = failureOf { api.account() } as Failure.Rejected
            assertTrue(failure.sessionClosed)
            assertEquals(SessionState.SignedOut(expired = true), session.current())
        }
    }

    @Test fun `un 401 de la sesión anterior no cierra la nueva`() = runBlocking {
        session.signIn(ANA, "vieja")
        server.enqueue(json("""{"code":"INVALID_TOKEN","error":"No"}""", 401).newBuilder().headersDelay(300, TimeUnit.MILLISECONDS).build())
        val call = async(Dispatchers.IO) { runCatching { api.account() } }
        server.takeRequest()
        session.signIn(ANA, "nueva")
        assertTrue(call.await().exceptionOrNull() is ApiException)
        assertTrue(session.current() is SessionState.SignedIn)
    }

    @Test fun `aceptar los términos dice expresamente que se aceptan y la edad`() = runBlocking {
        server.enqueue(MockResponse(code = 204))
        api.acceptTerms(TermsAcceptance("v2", acceptsTerms = true, over15 = true))
        val sent = server.takeRequest().body!!.utf8()
        assertTrue(sent, """"aceptaTerminos":true""" in sent && """"mayorDe15":true""" in sent)
    }

    @Test fun `una respuesta que no es de la API es un fallo, no un cierre`() = runBlocking {
        server.enqueue(json("<html>Entra a la wifi</html>", 200))
        val failure = runCatching { api.account() }.exceptionOrNull()
        assertTrue("$failure", failure is IOException)
        assertEquals(Failure.Server, failure!!.toFailure())
    }

    private fun request() = PaymentRequest(
        key = "k", method = PaymentMethod.CARD, card = "aprobada", expectedTotal = 14.32,
        customer = Customer("Ana", "ana@cine.test"),
    )
}
