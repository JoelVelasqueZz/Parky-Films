package com.parkyfilms.app

import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.points.PointsHistoryViewModel
import com.parkyfilms.app.points.PointsViewModel
import com.parkyfilms.app.points.moveText
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.Page
import com.parkyfilms.core.data.network.Pagination
import com.parkyfilms.core.data.points.RedemptionsRepository
import com.parkyfilms.core.model.Level
import com.parkyfilms.core.model.LevelTier
import com.parkyfilms.core.model.NextLevel
import com.parkyfilms.core.model.Points
import com.parkyfilms.core.model.PointsKind
import com.parkyfilms.core.model.PointsMove
import com.parkyfilms.core.model.Redeemed
import com.parkyfilms.core.model.Redemption
import com.parkyfilms.core.model.Reward
import com.parkyfilms.core.model.RewardInfo
import java.io.IOException
import java.time.Duration
import java.time.Instant
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test

private val SWEETS = Reward(2, "Combo de dulces", "Dulces surtidos", 200, stock = 50, validDays = 30)
private val VIP = Reward(3, "Acceso VIP", "Una sala mejor", 800, stock = 3, validDays = 30)
private val NOW: Instant = Instant.parse("2026-12-30T17:00:00Z")

private open class PointsApi : FakeApi() {
    var balance = 635
    var list = emptyList<Redemption>()
    val sent = mutableListOf<Int>()
    val calls = mutableListOf<String>()
    var gate: CompletableDeferred<Unit>? = null
    /** Lo que le pasa a la respuesta de un canje que el servidor sí hizo o no */
    var fails: Exception? = null
    var reaches = true
    var listOffline = false
    var movements = 45
    var balanceOffline = false

    fun redeemNow(reward: Reward) = Redemption("CODIGO${list.size + 1}", RewardInfo(reward.id, reward.name), NOW, NOW.plus(Duration.ofDays(30)))
        .also { list = listOf(it) + list; balance -= reward.points }

    override suspend fun level(): Level { calls += "nivel"; return answer(Level("extra", 1, NextLevel("reparto", 5), null, listOf(LevelTier("extra", "Extra", 1, 100), LevelTier("reparto", "Reparto", 6, 200)))) }
    override suspend fun points(): Points { calls += "saldo"; if (balanceOffline) throw IOException("sin red"); return answer(Points(balance, balance / 100.0)) }
    override suspend fun rewards() = answer(listOf(VIP, SWEETS))
    override suspend fun redemptions(): List<Redemption> { if (listOffline) throw IOException("sin red"); return answer(list) }
    override suspend fun redeem(id: Int): Redeemed {
        sent += id
        gate?.await()
        val done = if (reaches) redeemNow(listOf(SWEETS, VIP).first { it.id == id }) else null
        fails?.let { throw it }
        return answer(Redeemed(done!!.code, 200, done.expiresAt))
    }
    override suspend fun pointsHistory(page: Int, limit: Int) =
        answer(Page(List(minOf(limit, movements - (page - 1) * limit)) { PointsMove((page - 1) * limit + it, PointsKind.EARNED, 5, "Compra", NOW) }, Pagination(page, page * limit < movements)))
}

@OptIn(ExperimentalCoroutinesApi::class)
class PointsTest {
    @get:Rule val main = MainDispatcherRule()
    private val api = PointsApi()
    private val session = testSession()
    private val documents = FakeDocuments()
    private fun repository() = RedemptionsRepository(api, documents, session, CoroutineScope(SupervisorJob() + UnconfinedTestDispatcher(main.dispatcher.scheduler)))
    private fun points() = PointsViewModel(api, repository(), session).apply { refresh() }

    @Before fun signIn() = runTest { session.signIn(ANA, "token") }

    @Test fun `muestra el saldo después del nivel, porque el regalo de cumpleaños lo cambia`() = runTest {
        val state = points().state.value
        assertEquals(listOf("nivel", "saldo"), api.calls)
        assertEquals(635, state.balance)
        assertEquals(listOf("Combo de dulces", "Acceso VIP"), state.rewards?.map { it.name })
        assertEquals(165, state.missing(VIP))
        assertEquals(0, state.missing(SWEETS))
    }

    @Test fun `dos toques canjean una sola vez y dejan el código en el teléfono`() = runTest {
        val model = points()
        api.gate = CompletableDeferred()
        model.choose(SWEETS); model.redeem(); model.redeem()
        assertTrue(model.state.value.busy)
        api.gate!!.complete(Unit)
        assertEquals(listOf(2), api.sent)
        assertEquals("CODIGO1", model.state.value.redeemed)
        assertEquals(435, model.state.value.balance)
        api.offline = true
        assertEquals("CODIGO1", repository().items.first().single().code)
    }

    @Test fun `el código queda guardado aunque la lista no llegue después`() = runTest {
        val model = points()
        api.gate = CompletableDeferred()
        model.choose(SWEETS); model.redeem()
        api.listOffline = true
        api.gate!!.complete(Unit)
        val saved = repository().items.first().single()
        assertEquals("CODIGO1" to "Combo de dulces", saved.code to saved.reward.name)
    }

    @Test fun `si se pierde la respuesta busca el código antes de dejar repetir`() = runTest(main.dispatcher) {
        val model = points()
        api.fails = IOException("corte")
        model.choose(SWEETS); model.redeem()
        advanceUntilIdle()
        assertEquals("CODIGO1", model.state.value.redeemed)
        assertEquals(1, api.sent.size)
    }

    @Test fun `un canje anterior de la misma recompensa no se confunde con este`() = runTest(main.dispatcher) {
        val model = points()
        api.redeemNow(SWEETS) // en la web, con la app abierta
        api.fails = IOException("corte"); api.reaches = false
        model.choose(SWEETS); model.redeem()
        advanceUntilIdle()
        assertNull(model.state.value.redeemed)
        assertEquals(UiText.Res(R.string.redeem_not_done), model.state.value.message)
        assertFalse(model.state.value.unsure)
    }

    @Test fun `sin poder comprobarlo no deja canjear nada más hasta saberlo`() = runTest(main.dispatcher) {
        val model = points()
        api.gate = CompletableDeferred(); api.fails = IOException("corte")
        model.choose(SWEETS); model.redeem()
        api.listOffline = true
        api.gate!!.complete(Unit)
        advanceUntilIdle()
        assertTrue(model.state.value.unsure)
        model.dismiss(); model.choose(VIP); model.redeem()
        advanceUntilIdle()
        assertEquals(listOf(2), api.sent)
        api.listOffline = false
        model.redeem()
        advanceUntilIdle()
        assertEquals(listOf(2), api.sent)
        assertEquals("CODIGO1", model.state.value.redeemed)
    }

    @Test fun `la duda de un canje sobrevive a cerrar la app, y no pasa a otra cuenta`() = runTest(main.dispatcher) {
        val first = points()
        api.gate = CompletableDeferred()
        first.choose(SWEETS); first.redeem()
        // Se cierra la app con el canje en camino: el servidor sí lo hizo
        first.viewModelScope.cancel()
        api.gate = null; api.redeemNow(SWEETS)

        session.signIn(ANA.copy(id = 9), "otro")
        val other = points()
        assertFalse(other.state.value.unsure)

        session.signIn(ANA, "token")
        val second = points()
        assertTrue(second.state.value.unsure)
        second.choose(SWEETS); second.redeem()
        advanceUntilIdle()
        assertEquals("CODIGO1", second.state.value.redeemed)
        assertEquals(listOf(2), api.sent)
        assertFalse(second.state.value.unsure)
    }

    @Test fun `cerrar el panel durante el canje no esconde el resultado`() = runTest {
        val model = points()
        api.gate = CompletableDeferred(); api.reaches = false; api.fails = ApiException(400, "CANNOT_REDEEM", "Límite alcanzado")
        model.choose(SWEETS); model.redeem(); model.dismiss()
        assertNull(model.state.value.chosen)
        api.gate!!.complete(Unit)
        assertEquals(UiText.Plain("Límite alcanzado"), model.state.value.message)
        assertFalse(model.state.value.busy)
        model.choose(SWEETS)
        assertNull(model.state.value.message)
    }

    @Test fun `si falla solo el saldo, se dice y se puede reintentar`() = runTest {
        api.balanceOffline = true
        val model = points()
        assertEquals(Failure.Offline, model.state.value.balanceFailure)
        assertNull(model.state.value.failure)
        api.balanceOffline = false
        model.refresh()
        assertEquals(635 to 6.35, model.state.value.let { it.balance to it.worth })
        assertNull(model.state.value.balanceFailure)
    }

    @Test fun `sin conexión no se envía nada`() = runTest {
        val model = points()
        api.offline = true; api.listOffline = true
        model.choose(SWEETS); model.redeem()
        assertTrue(api.sent.isEmpty())
        assertEquals(UiText.Res(R.string.error_offline), model.state.value.message)
    }

    @Test fun `el motivo del servidor se muestra tal cual`() = runTest {
        val model = points()
        api.reaches = false; api.fails = ApiException(400, "CANNOT_REDEEM", "Has alcanzado el límite de 1 canjes para esta recompensa")
        model.choose(SWEETS); model.redeem()
        assertEquals(UiText.Plain("Has alcanzado el límite de 1 canjes para esta recompensa"), model.state.value.message)
        assertFalse(model.state.value.unsure)
    }

    @Test fun `un código deja de estar vigente al usarse o vencer`() {
        val code = Redemption("A", RewardInfo(2, "Combo"), NOW, NOW.plusSeconds(60))
        assertTrue(code.active(NOW))
        assertFalse(code.active(NOW.plusSeconds(60)))
        assertFalse(code.copy(used = true).active(NOW))
    }

    @Test fun `al cerrar la sesión no queda ningún código en el teléfono`() = runTest {
        api.redeemNow(SWEETS)
        val codes = repository().apply { refresh() }
        assertTrue(documents.everything().contains("CODIGO1"))
        session.signOut()
        assertTrue(codes.items.first().isEmpty())
        assertFalse(documents.everything().contains("CODIGO1"))
    }

    @Test fun `el historial llega por páginas y resume la compra`() = runTest {
        val model = PointsHistoryViewModel(api)
        assertEquals(20, model.state.value.moves.size)
        model.more(); model.more()
        assertEquals(45, model.state.value.moves.size)
        assertFalse(model.state.value.hasMore)
        assertEquals("Compra 0ee5eba4, $1.71", moveText("Compra - Orden 0ee5eba4-cd06-403d-8670-8197f307b535 ($1.71)"))
        assertEquals("Puntos de bienvenida", moveText("Puntos de bienvenida"))
    }
}
