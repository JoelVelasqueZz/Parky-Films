package com.parkyfilms.app

import com.parkyfilms.app.scan.CodeScanner
import com.parkyfilms.app.scan.Scan
import com.parkyfilms.app.staff.DeskResult
import com.parkyfilms.app.staff.RewardDeskViewModel
import com.parkyfilms.app.staff.SentCodes
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.Delivery
import com.parkyfilms.core.model.User
import com.parkyfilms.core.model.Verified
import java.net.ConnectException
import java.net.SocketTimeoutException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test

class RewardDeskTest {
    @get:Rule val main = MainDispatcherRule()

    private inner class DeskApi : FakeApi() {
        val sent = mutableListOf<String>()
        val answers = ArrayDeque<() -> Delivery>()
        var gate: CompletableDeferred<Unit>? = null
        var role = "empleado"
        override suspend fun useReward(code: String): Delivery { sent += code; gate?.await(); return answers.removeFirst()() }
        override suspend fun verify() = Verified(User(3, "Eva", "eva@cine.test", role))
    }

    private val api = DeskApi()
    private val session = testSession()
    private val sent = SentCodes()
    private fun desk() = RewardDeskViewModel(api, session, sent) { TODAY.atTime(19, 0) }
    private fun RewardDeskViewModel.write(code: String) { set("codigo", code); send() }
    private val used = { throw ApiException(400, "CODE_USED", "«Combo» ya se entregó el 31 de diciembre a las 11:30") }

    @Before fun signIn() = runTest { session.signIn(User(3, "Eva", "eva@cine.test", "empleado"), "token") }

    @Test fun `al leer el código dice qué recompensa se entrega`() = runTest {
        api.answers += { Delivery("Combo clásico") }
        val desk = desk()
        desk.scan(CodeScanner { Scan.Read("8EWAYP0T") })
        assertEquals(DeskResult.Deliver("Combo clásico"), desk.result.value)
        api.answers += { Delivery("Agua") }
        desk.write(" 8ewa yp0t ")
        assertEquals(listOf("8EWAYP0T", "8EWAYP0T"), api.sent)
    }

    @Test fun `leer dos veces mientras se comprueba entrega una`() = runTest {
        api.gate = CompletableDeferred()
        api.answers += { Delivery("Agua") }
        val desk = desk()
        desk.write("8EWAYP0T"); desk.send(); desk.scan(CodeScanner { Scan.Read("8EWAYP0T") })
        api.gate!!.complete(Unit)
        assertEquals(1, api.sent.size)
    }

    @Test fun `usado, vencido o ajeno no se entrega`() = runTest {
        val desk = desk()
        api.answers += used
        desk.write("8EWAYP0T")
        assertEquals(DeskResult.Used("«Combo» ya se entregó el 31 de diciembre a las 11:30"), desk.result.value)
        api.answers += { throw ApiException(400, "CODE_EXPIRED", "Este código ha expirado") }
        desk.write("8EWAYP0T")
        assertEquals(DeskResult.Refused(R.string.reward_expired_desk), desk.result.value)
        api.answers += { throw ApiException(404, "CODE_NOT_FOUND", "No encontrado") }
        desk.write("8EWAYP0T")
        assertEquals(DeskResult.Refused(R.string.reward_fake), desk.result.value)
    }

    @Test fun `el QR de una entrada no es una recompensa`() = runTest {
        val desk = desk()
        desk.scan(CodeScanner { Scan.Read("PF-T1:VUVD82DNHU") })
        assertEquals(DeskResult.Refused(R.string.reward_fake), desk.result.value)
        assertTrue(api.sent.isEmpty())
    }

    @Test fun `sin red no se entrega, y con la respuesta perdida no se adivina`() = runTest {
        val desk = desk()
        api.answers += { throw ConnectException() }
        desk.write("8EWAYP0T")
        assertEquals(DeskResult.NotSent, desk.result.value)
        api.answers += { throw SocketTimeoutException() }
        desk.again()
        assertEquals(DeskResult.Unsure, desk.result.value)
        api.answers += used
        desk.again()
        assertTrue((desk.result.value as DeskResult.Used).maybeOurs)
        // La siguiente vez ya no
        api.answers += used
        desk.again()
        assertFalse((desk.result.value as DeskResult.Used).maybeOurs)
    }

    @Test fun `al volver a la pantalla se recuerda el código sin respuesta`() = runTest {
        api.answers += { throw SocketTimeoutException() }
        desk().write("8EWAYP0T")
        api.answers += used
        val again = desk()
        again.write("8EWAYP0T")
        assertTrue((again.result.value as DeskResult.Used).maybeOurs)
    }

    @Test fun `quien ya no es del personal sale del modo empleado`() = runTest {
        api.role = "cliente"
        api.answers += { throw ApiException(404, "CODE_NOT_FOUND", "No encontrado") }
        desk().write("8EWAYP0T")
        assertFalse(session.state.value.user!!.staff)
    }
}
