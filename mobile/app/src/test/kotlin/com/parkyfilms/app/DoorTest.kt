package com.parkyfilms.app

import androidx.compose.runtime.mutableIntStateOf
import androidx.lifecycle.viewModelScope
import androidx.navigation3.runtime.NavKey
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.navigation.*
import com.parkyfilms.app.scan.CodeScanner
import com.parkyfilms.app.scan.Scan
import com.parkyfilms.app.staff.DoorResult
import com.parkyfilms.app.staff.DoorViewModel
import com.parkyfilms.app.staff.SentCodes
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.*
import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.time.LocalTime
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.cancel
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test

class DoorTest {
    @get:Rule val main = MainDispatcherRule()

    private val now = TODAY.atTime(19, 0)
    private val valid = TicketCheck(CheckResult.VALID, people = 3, types = mapOf(TicketType.ADULT to 2, TicketType.CHILD to 1), seats = listOf("A1", "A2", "A3"))
    private fun used(at: LocalTime) = TicketCheck(CheckResult.USED, usedAt = TODAY.atTime(at).atZone(CINEMA_ZONE).toInstant())

    private inner class DoorApi : FakeApi() {
        val read = mutableListOf<String>()
        val answers = ArrayDeque<() -> TicketCheck>()
        var gate: CompletableDeferred<Unit>? = null
        var role = "empleado"
        var shows = listOf(todayShow("a", finished = true), todayShow("b"))

        override suspend fun todayShows() = answer(shows)
        override suspend fun validateTicket(body: CodeRequest): TicketCheck {
            read += body.code
            gate?.await()
            return answers.removeFirst()()
        }
        override suspend fun verify() = Verified(User(3, "Eva", "eva@cine.test", role))
    }

    private fun todayShow(id: String, finished: Boolean = false) =
        TodayShow(id, "Duna", "12+", TODAY, LocalTime.of(19, 50), "Sala 4", "2D", "doblada", finished = finished, sold = 40, entered = 12)

    private val api = DoorApi()
    private val session = testSession()
    private val sent = SentCodes()
    private fun door() = DoorViewModel(api, session, sent) { now }.apply { refresh() }
    private fun DoorViewModel.write(code: String) { set("codigo", code); send() }

    @Before fun signIn() = runTest { session.signIn(User(3, "Eva", "eva@cine.test", "empleado"), "token") }

    @Test fun `leer el QR valida lo leído tal cual y dice cuántas personas pasan`() = runTest {
        api.answers += { valid }
        val door = door()
        door.scan(CodeScanner { Scan.Read("PF-T1:VUVD82DNHU") })
        assertEquals(listOf("PF-T1:VUVD82DNHU"), api.read)
        assertEquals(DoorResult.Answer(valid), door.result.value)
    }

    @Test fun `dos toques o una lectura mientras se comprueba envían una sola`() = runTest {
        api.gate = CompletableDeferred()
        api.answers += { valid }
        val door = door()
        door.write("VUVD82DNHU"); door.send()
        door.scan(CodeScanner { Scan.Read("PF-T1:VUVD82DNHU") })
        api.gate!!.complete(Unit)
        assertEquals(1, api.read.size)
        assertEquals("", door.state.value["codigo"])
    }

    @Test fun `sin red no se valida ni parece válida`() = runTest {
        api.answers += { throw ConnectException("sin red") }
        val door = door()
        door.write("VUVD82DNHU")
        assertEquals(DoorResult.NotSent, door.result.value)
        // Se puede repetir sin volver a leer
        api.answers += { valid }
        door.again()
        assertEquals(DoorResult.Answer(valid), door.result.value)
        assertEquals(listOf("VUVD82DNHU", "VUVD82DNHU"), api.read)
    }

    @Test fun `si se corta después de enviar, no se adivina`() = runTest {
        api.answers += { throw SocketTimeoutException() }
        val door = door()
        door.write("vuvd 82dnhu")
        assertEquals(DoorResult.Unsure, door.result.value)
        // Al leerla otra vez figura usada: pudo ser el intento que se cortó
        api.answers += { used(LocalTime.of(19, 0)) }
        door.write("PF-T1:VUVD82DNHU")
        assertTrue((door.result.value as DoorResult.Answer).maybeOurs)
        // La siguiente vez ya no: quien la trae es otra persona
        api.answers += { used(LocalTime.of(19, 0)) }
        door.write("VUVD82DNHU")
        assertFalse((door.result.value as DoorResult.Answer).maybeOurs)
    }

    @Test fun `salir de la pantalla a mitad de una comprobación no olvida la duda`() = runTest {
        api.gate = CompletableDeferred()
        val first = door()
        first.write("VUVD82DNHU")
        first.viewModelScope.cancel()
        api.gate = null
        api.answers += { used(LocalTime.of(19, 0)) }
        val second = door()
        second.write("VUVD82DNHU")
        assertTrue((second.result.value as DoorResult.Answer).maybeOurs)
    }

    @Test fun `una entrada usada mucho antes del corte no se disculpa`() = runTest {
        api.answers += { throw ApiException(500, null, null) }
        val door = door()
        door.write("VUVD82DNHU")
        assertEquals(DoorResult.Unsure, door.result.value)
        api.answers += { used(LocalTime.of(18, 20)) }
        door.again()
        assertFalse((door.result.value as DoorResult.Answer).maybeOurs)
    }

    @Test fun `perder el rol a mitad del turno cierra el modo empleado`() = runTest {
        api.answers += { throw ApiException(403, "INSUFFICIENT_PERMISSIONS", "Acceso denegado") }
        api.role = "cliente"
        val door = door()
        door.write("VUVD82DNHU")
        assertNull(door.result.value)
        assertFalse(session.state.value.user!!.staff)
    }

    @Test fun `sin código no se envía nada`() = runTest {
        val door = door()
        door.send()
        assertTrue("codigo" in door.state.value.errors)
        assertTrue(api.read.isEmpty())
    }

    @Test fun `sin cámara queda escribir el código`() = runTest {
        val door = door()
        door.scan(CodeScanner { Scan.Unavailable })
        assertEquals(UiText.Res(R.string.scanner_unavailable), door.state.value.failure)
    }

    @Test fun `las funciones terminadas quedan al final, y tras validar se cuenta de nuevo`() = runTest {
        val door = door()
        assertEquals(listOf("b", "a"), door.shows.value.shows!!.map { it.id })
        api.shows = listOf(todayShow("b").copy(entered = 15))
        api.answers += { valid }
        door.write("VUVD82DNHU")
        assertEquals(15, door.shows.value.shows!!.single().entered)
    }

    @Test fun `solo el personal es personal`() {
        fun user(role: String) = User(1, "a", "a@a.test", role)
        assertTrue(user("empleado").staff && user("admin").staff)
        assertFalse(user("cliente").staff || user("").staff || user("Empleado").staff)
    }

    @Test fun `sin el rol se cierran las pantallas del personal y las de la cuenta siguen`() {
        val navigator = Navigator(TABS.map { mutableListOf<NavKey>(it) }, mutableIntStateOf(0))
        navigator.openTab(Profile)
        navigator.open(History); navigator.open(Staff)
        navigator.closeStaff()
        assertEquals(History, navigator.current)
        navigator.open(Staff)
        navigator.closePrivate()
        assertEquals(Profile, navigator.current)
    }

    @Test fun `la edad que se comprueba en la puerta sale de la clasificación`() {
        fun show(rating: String?) = TicketShow("Duna", rating, TODAY, LocalTime.NOON, "Sala 1")
        assertEquals(15, show("15+").minAge)
        assertNull(show("A").minAge)
        assertNull(show(null).minAge)
        assertTrue(valid.reducedFare)
        assertFalse(valid.copy(types = mapOf(TicketType.ADULT to 3, TicketType.CHILD to 0)).reducedFare)
    }
}
