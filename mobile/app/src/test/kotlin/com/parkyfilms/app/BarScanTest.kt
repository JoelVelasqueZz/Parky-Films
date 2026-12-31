package com.parkyfilms.app

import com.parkyfilms.app.scan.CodeScanner
import com.parkyfilms.app.scan.Scan
import com.parkyfilms.app.staff.BarScan
import com.parkyfilms.app.staff.BarScanViewModel
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.BarCheck
import com.parkyfilms.core.model.BarOrder
import com.parkyfilms.core.model.BarOrderState
import com.parkyfilms.core.model.BarScanned
import com.parkyfilms.core.model.CodeRequest
import com.parkyfilms.core.model.User
import com.parkyfilms.core.model.Verified
import java.net.ConnectException
import java.net.SocketTimeoutException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test

class BarScanTest {
    @get:Rule val main = MainDispatcherRule()

    private val started = BarCheck(BarScanned.STARTED, BarOrder("o1", BarOrderState.PREPARING, TODAY, "1 × Combo"))

    private inner class ScanApi : FakeApi() {
        val read = mutableListOf<String>()
        val answers = ArrayDeque<() -> BarCheck>()
        var gate: CompletableDeferred<Unit>? = null

        override suspend fun scanBarOrder(body: CodeRequest): BarCheck {
            read += body.code
            gate?.await()
            return answers.removeFirst()()
        }
        override suspend fun verify() = Verified(User(3, "Eva", "eva@cine.test", "cliente"))
    }

    private val api = ScanApi()
    private val session = testSession()
    private fun bar() = BarScanViewModel(api, session)
    private fun BarScanViewModel.write(code: String) { set("codigo", code); send() }

    @Before fun signIn() = runTest { session.signIn(User(3, "Eva", "eva@cine.test", "empleado"), "token") }

    @Test fun `leer la compra la manda a preparar, y dos lecturas a la vez envían una`() = runTest {
        api.gate = CompletableDeferred()
        api.answers += { started }
        val bar = bar()
        val scanner = CodeScanner { Scan.Read("PF-T1:VUVD82DNHU") }
        bar.scan(scanner); bar.scan(scanner); bar.send()
        api.gate!!.complete(Unit)
        assertEquals(listOf("PF-T1:VUVD82DNHU"), api.read)
        assertEquals(BarScan.Answer(started), bar.result.value)
    }

    @Test fun `sin red o con un corte no parece empezado, y se comprueba otra vez sin leer de nuevo`() = runTest {
        val bar = bar()
        api.answers += { throw ConnectException() }
        bar.write("VUVD82DNHU")
        assertEquals(BarScan.NotSent, bar.result.value)
        api.answers += { throw SocketTimeoutException() }
        bar.again()
        assertEquals(BarScan.Unsure, bar.result.value)
        api.answers += { started.copy(result = BarScanned.PREPARING) }
        bar.again()
        assertEquals(BarScanned.PREPARING, (bar.result.value as BarScan.Answer).check.result)
        assertEquals(listOf("VUVD82DNHU", "VUVD82DNHU", "VUVD82DNHU"), api.read)
    }

    @Test fun `sin código no se envía, y sin permiso se cierra el modo empleado`() = runTest {
        val bar = bar()
        bar.send()
        assertTrue("codigo" in bar.state.value.errors)
        api.answers += { throw ApiException(403, "INSUFFICIENT_PERMISSIONS", "Acceso denegado") }
        bar.write("VUVD82DNHU")
        assertNull(bar.result.value)
        assertEquals("cliente", session.current().user!!.role)
    }
}
