package com.parkyfilms.app

import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.pickup.PickupViewModel
import com.parkyfilms.app.pickup.screenCode
import com.parkyfilms.app.scan.CodeScanner
import com.parkyfilms.app.scan.Scan
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.orders.BarOrdersRepository
import com.parkyfilms.core.model.*
import com.parkyfilms.core.model.User
import java.io.IOException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test

class PickupTest {
    @get:Rule val main = MainDispatcherRule()

    private class BarApi : FakeApi() {
        var orders = listOf(BarOrder("o1", BarOrderState.PAID, TODAY, "2 × Canguil"))
        val codes = mutableListOf<String>()
        var failure: IOException? = null
        var gate: CompletableDeferred<Unit>? = null

        override suspend fun barOrders() = answer(orders)
        override suspend fun requestBarOrders(body: BarRequest) {
            codes += body.code
            gate?.await()
            failure?.let { throw it }
            orders = orders.map { it.copy(state = BarOrderState.PREPARING) }
        }
    }

    private val api = BarApi()
    private val session = testSession()
    private val documents = FakeDocuments()
    private fun saved() = BarOrdersRepository(api, documents, session, CoroutineScope(SupervisorJob() + UnconfinedTestDispatcher(main.dispatcher.scheduler)))
    private fun pickup() = PickupViewModel(api, saved()) { TODAY.atTime(19, 0) }.apply { refresh() }

    @Before fun signIn() = runTest { session.signIn(User(1, "Ana", "ana@cine.test", "cliente"), "token") }
    private fun reads(result: Scan) = CodeScanner { result }

    @Test fun `el QR de la pantalla del bar trae su código dentro de un enlace`() {
        assertEquals("K7M2QX", screenCode("http://localhost:4200/retiro?codigo=K7M2QX"))
        assertEquals("K7M2QX", screenCode("https://parky.test/retiro?a=1&codigo=k7m2qx#x"))
        assertEquals("K7M2QX", screenCode(" k7m2qx "))
        assertNull(screenCode("PF-T1:VUVD82DNHU"))
        assertNull(screenCode("https://otra.test/menu"))
    }

    @Test fun `leer el QR pide lo de hoy y muestra en qué va`() = runTest {
        val model = pickup()
        assertTrue(model.pickup.value.waiting)
        model.scan(reads(Scan.Read("http://localhost:4200/retiro?codigo=K7M2QX")))
        assertEquals(listOf("K7M2QX"), api.codes)
        assertEquals(BarOrderState.PREPARING, model.pickup.value.orders!!.single().state)
        assertFalse(model.pickup.value.waiting)
    }

    @Test fun `el QR de otra cosa no se envía`() = runTest {
        val model = pickup()
        model.scan(reads(Scan.Read("PF-T1:VUVD82DNHU")))
        assertTrue(api.codes.isEmpty())
        assertEquals(UiText.Res(R.string.not_the_bar_screen), model.state.value.failure)
    }

    @Test fun `un código vencido se explica con el motivo del servidor y se puede repetir`() = runTest {
        val model = pickup()
        api.failure = ApiException(400, "QR_EXPIRED", "Ese código ya cambió")
        model.set("codigo", "viejo1"); model.send()
        assertEquals(UiText.Plain("Ese código ya cambió"), model.state.value.failure)
        assertTrue(model.pickup.value.waiting)
        api.failure = null
        model.set("codigo", " k7m2qx "); model.send()
        assertEquals(listOf("VIEJO1", "K7M2QX"), api.codes)
        assertEquals("", model.state.value["codigo"])
    }

    @Test fun `tocar dos veces pide una sola`() = runTest {
        val model = pickup()
        api.gate = CompletableDeferred()
        model.set("codigo", "K7M2QX")
        model.send(); model.send()
        api.gate!!.complete(Unit)
        assertEquals(1, api.codes.size)
    }

    @Test fun `sin cámara se escribe el código, y cerrarla no es un error`() = runTest {
        val model = pickup()
        model.scan(reads(Scan.Cancelled))
        assertNull(model.state.value.failure)
        model.scan(reads(Scan.Unavailable))
        assertEquals(UiText.Res(R.string.scanner_unavailable), model.state.value.failure)
        model.send()
        assertTrue("codigo" in model.state.value.errors)
        assertTrue(api.codes.isEmpty())
    }

    @Test fun `si la respuesta se pierde, lo que se ve es lo que dice el servidor`() = runTest {
        val model = pickup()
        api.failure = IOException("corte")
        // Llegó a prepararse, pero la respuesta no volvió
        api.orders = api.orders.map { it.copy(state = BarOrderState.PREPARING) }
        model.set("codigo", "K7M2QX"); model.send()
        assertEquals(BarOrderState.PREPARING, model.pickup.value.orders!!.single().state)
        assertNull(model.state.value.failure)
    }

    @Test fun `solo se ofrece pedir lo que ya toca, y pasada la medianoche también lo de anoche`() = runTest {
        api.orders = listOf(BarOrder("o1", BarOrderState.PAID, TODAY.plusDays(2), "Combo"))
        assertFalse(pickup().pickup.value.waiting)
        api.orders = listOf(BarOrder("o1", BarOrderState.PAID, TODAY.minusDays(1), "Combo"))
        assertTrue(pickup().pickup.value.waiting)
    }

    @Test fun `lo que está listo va primero, después lo que se prepara, y lo ya entregado no estorba`() = runTest {
        api.orders = listOf(BarOrder("o5", BarOrderState.DELIVERED, TODAY, "Agua"), BarOrder("o4", BarOrderState.PAID, TODAY.plusDays(2), "Combo"),
            BarOrder("o3", BarOrderState.PAID, TODAY.plusDays(1), "Combo"), BarOrder("o2", BarOrderState.PREPARING, TODAY, "Agua"), BarOrder("o1", BarOrderState.READY, TODAY, "Agua"))
        assertEquals(listOf("o1", "o2", "o3", "o4"), pickup().pickup.value.orders!!.map { it.orderId })
    }

    @Test fun `al entregarse sigue a la vista, y al volver a entrar ya no`() = runTest {
        val model = pickup()
        api.orders = api.orders.map { it.copy(state = BarOrderState.DELIVERED) }
        model.refresh()
        assertEquals(BarOrderState.DELIVERED, model.pickup.value.orders!!.single().state)
        assertEquals(emptyList<BarOrder>(), pickup().pickup.value.orders)
    }

    @Test fun `el QR para retirar se enseña sin conexión`() = runTest {
        api.orders = listOf(BarOrder("o1", BarOrderState.PAID, TODAY, "Combo", qr = "PF-S1:VUVD82DNHU"))
        pickup()
        api.offline = true
        // La app se cerró y se volvió a abrir
        val state = pickup().pickup.value
        assertEquals("PF-S1:VUVD82DNHU", state.due.single().qr)
        assertEquals("VUVD82DNHU", state.due.single().code)
        assertEquals(Failure.Offline, state.failure)
    }

    @Test fun `un corte al actualizar conserva lo que ya se veía`() = runTest {
        val model = pickup()
        api.offline = true
        model.refresh()
        assertEquals(1, model.pickup.value.orders!!.size)
        assertTrue(model.pickup.value.failure != null)
        api.offline = false
        model.refresh()
        assertNull(model.pickup.value.failure)
    }
}
