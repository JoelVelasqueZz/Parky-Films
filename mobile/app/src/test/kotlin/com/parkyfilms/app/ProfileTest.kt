package com.parkyfilms.app

import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.value
import com.parkyfilms.app.info.SupportViewModel
import com.parkyfilms.app.profile.BillingViewModel
import com.parkyfilms.app.profile.CardsViewModel
import com.parkyfilms.app.profile.Choices
import com.parkyfilms.app.profile.DeleteAccountViewModel
import com.parkyfilms.app.profile.PasswordViewModel
import com.parkyfilms.app.profile.PersonalViewModel
import com.parkyfilms.app.profile.PreferencesViewModel
import com.parkyfilms.app.profile.parseExpiry
import com.parkyfilms.core.data.booking.PaymentFlow
import com.parkyfilms.core.data.catalog.CatalogRepository
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.*
import java.time.LocalDate
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class ProfileTest {
    @get:Rule val main = MainDispatcherRule()
    private val ana = User(7, "Ana Vera", "ana@cine.test")

    private inner class ProfileApi : FakeApi() {
        var account = Account(lastName = "Vera", phone = "0991234567", documentType = DocumentType.CEDULA, document = "1710034065", birthDate = LocalDate.of(2000, 5, 9))
        val saved = mutableListOf<AccountUpdate>()
        val users = mutableListOf<UserUpdate>()
        val passwords = mutableListOf<PasswordChange>()
        val deletions = mutableListOf<DeleteAccountRequest>()
        val messages = mutableListOf<SupportRequest>()
        val cards = mutableListOf<NewCard>()
        val billings = mutableListOf<BillingUpdate>()
        var failure: ApiException? = null

        private fun check() { failure?.let { throw it } }
        override suspend fun account() = answer(account)
        override suspend fun updateAccount(body: AccountUpdate) { check(); saved += body }
        override suspend fun updateUser(id: Int, body: UserUpdate): User { check(); users += body; return ana.copy(name = body.name ?: ana.name, email = body.email ?: ana.email) }
        override suspend fun addCard(body: NewCard) {
            check(); cards += body
            account = account.copy(cards = listOf(SavedCard(5, body.brand, body.last4, body.month, body.year)))
        }
        override suspend fun removeCard(id: Int) { check(); account = account.copy(cards = account.cards.filter { it.id != id }) }
        override suspend fun saveBilling(body: BillingUpdate) { check(); billings += body }
        val preferences = mutableListOf<PreferencesUpdate>()
        var gate: CompletableDeferred<Unit>? = null
        override suspend fun savePreferences(body: PreferencesUpdate) { preferences += body; gate?.await(); check() }
        override suspend fun changePassword(body: PasswordChange) { check(); passwords += body }
        override suspend fun deleteAccount(body: DeleteAccountRequest) { check(); deletions += body }
        override suspend fun supportRequests() = answer(listOf(SupportCase(1, SupportReason.QUESTION, "¿Abren el 1 de enero?", answer = "Sí")))
        override suspend fun support(body: SupportRequest) { check(); messages += body }
    }

    private val api = ProfileApi()
    private val session = testSession()
    private fun cards() = CardsViewModel(api) { LocalDate.of(2026, 12, 30).atTime(12, 0) }

    @Test fun `una tarjeta se guarda con lo justo y se puede quitar`() = runTest {
        val model = cards()
        assertEquals(emptyList<SavedCard>(), model.cards.value.value)
        model.choose("Mastercard"); model.set("ultimos4", "4242"); model.set("anio", "8/29")
        model.add()
        assertEquals(NewCard("Mastercard", "4242", 8, 2029), api.cards.single())
        assertEquals("", model.state.value["ultimos4"])
        model.remove(model.cards.value.value!!.single())
        assertEquals(emptyList<SavedCard>(), model.cards.value.value)
    }

    @Test fun `el vencimiento se entiende con o sin barra, y uno imposible o pasado no se envía`() = runTest {
        assertEquals(8 to 2029, parseExpiry("0829"))
        assertEquals(12 to 2030, parseExpiry(" 12/2030 "))
        assertNull(parseExpiry("13/29")); assertNull(parseExpiry("829")); assertNull(parseExpiry(""))
        val model = cards()
        model.set("ultimos4", "42"); model.set("anio", "11/26")
        model.add()
        assertEquals(setOf("ultimos4", "anio"), model.state.value.errors.keys)
        assertTrue(api.cards.isEmpty())
    }

    @Test fun `la facturación se guarda y se puede volver a consumidor final`() = runTest {
        session.signIn(ana, "token")
        val model = BillingViewModel(api, session)
        assertEquals("Ana Vera", model.state.value["nombre"])
        assertFalse(model.billing.value.saved)
        model.save()
        assertEquals(setOf("documento"), model.state.value.errors.keys)
        model.set("documento", "1710034065"); model.save()
        assertEquals(BillingUpdate(DocumentType.CEDULA, "1710034065", "Ana Vera", null), api.billings.single())
        assertTrue(model.billing.value.saved)
        model.clear()
        assertEquals(BillingUpdate(), api.billings.last())
        assertFalse(model.billing.value.saved)
    }

    private fun preferences() = PreferencesViewModel(api, CatalogRepository(api, FakeDocuments())).apply { refresh() }

    @Test fun `los gustos guardados se ven aunque hoy no haya películas de ese género`() = runTest {
        api.account = api.account.copy(tastes = Tastes(listOf("Terror"), "3D"), permissions = Permissions(recommendations = true))
        val state = preferences().state.value
        assertEquals(listOf("Animación", "Ciencia Ficción", "Terror"), state.genres)
        assertEquals(Choices(listOf("Terror"), "3D", promotions = false, recommendations = true), state.chosen)
    }

    @Test fun `tocar varios seguidos guarda de uno en uno y manda el último`() = runTest {
        val model = preferences()
        api.gate = CompletableDeferred()
        model.toggle("Animación"); model.toggle("Ciencia Ficción"); model.toggle("Animación"); model.prefer("3D")
        assertEquals(1, api.preferences.size)
        api.gate!!.complete(Unit)
        assertEquals(listOf(listOf("Animación") to null, listOf("Ciencia Ficción") to "3D"), api.preferences.map { it.genres to it.format })
    }

    @Test fun `se envía solo lo que cambió, para no devolver un permiso quitado en la web`() = runTest {
        api.account = api.account.copy(tastes = Tastes(listOf("Terror"), "3D"), permissions = Permissions(recommendations = true))
        val model = preferences()
        model.toggle("Animación"); model.prefer(""); model.promotions(true)
        assertEquals(listOf(PreferencesUpdate(genres = listOf("Terror", "Animación")), PreferencesUpdate(format = ""), PreferencesUpdate(promotions = true)), api.preferences)
    }

    @Test fun `al volver a la pantalla se ve lo que cambió en la web, y sin red queda lo que había`() = runTest {
        val model = preferences()
        api.account = api.account.copy(permissions = Permissions(recommendations = true))
        model.refresh()
        assertTrue(model.state.value.chosen.recommendations)
        api.offline = true
        model.refresh()
        assertTrue(model.state.value.loaded is Load.Ready)
    }

    @Test fun `si no se pudo guardar, vuelve a lo guardado y lo dice`() = runTest {
        val model = preferences()
        api.failure = ApiException(500, null, "Falló", emptyMap())
        model.promotions(true)
        assertFalse(model.state.value.chosen.promotions)
        assertNotNull(model.state.value.failure)
        api.failure = null
        model.promotions(true)
        assertTrue(model.state.value.chosen.promotions)
        assertNull(model.state.value.failure)
    }

    private fun personal() = PersonalViewModel(api, session)

    @Test fun `los datos llegan escritos y se guardan solo si cambian`() = runTest {
        session.signIn(ana, "token")
        val model = personal()
        assertEquals("09/05/2000", model.state.value["fechaNacimiento"])
        model.set("nombre", "Ana María"); model.set("telefono", "")
        model.save()
        assertEquals("Ana María", session.state.value.user?.name)
        assertEquals(AccountUpdate("Vera", "", "cedula", "1710034065", "2000-05-09"), api.saved.single())
        // El correo no se tocó: no hace falta la contraseña
        assertEquals(UserUpdate(name = "Ana María"), api.users.single())
        assertTrue(model.state.value.done)
    }

    @Test fun `una fecha imposible o un documento sin número no se envían`() = runTest {
        session.signIn(ana, "token")
        val model = personal()
        model.set("fechaNacimiento", "31/02/2000"); model.set("telefono", "12")
        model.save()
        assertEquals(setOf("fechaNacimiento", "telefono"), model.state.value.errors.keys)
        assertTrue(api.saved.isEmpty())
    }

    @Test fun `sin número de documento tampoco se guarda su tipo`() = runTest {
        session.signIn(ana, "token")
        val model = personal()
        model.set("documento", " ")
        model.save()
        assertEquals("" to "", api.saved.single().run { documentType to document })
    }

    @Test fun `cambiar el correo pide la contraseña`() = runTest {
        session.signIn(ana, "token")
        val model = personal()
        model.set("email", "nueva@cine.test")
        model.save()
        assertEquals(setOf("passwordActual"), model.state.value.errors.keys)
        model.set("passwordActual", "clave-buena")
        model.save()
        assertEquals(UserUpdate("Ana Vera", "nueva@cine.test", "clave-buena"), api.users.single())
        assertEquals("nueva@cine.test", session.state.value.user?.email)
    }

    @Test fun `una contraseña equivocada se señala y la sesión sigue`() = runTest {
        session.signIn(ana, "token")
        api.failure = ApiException(401, "WRONG_PASSWORD", "Contraseña actual incorrecta")
        val model = PasswordViewModel(api).apply { set("currentPassword", "mala"); set("newPassword", "clave-nueva") }
        model.save()
        assertEquals(UiText.Plain("Contraseña actual incorrecta"), model.state.value.errors["currentPassword"])
        assertTrue(session.state.value is SessionState.SignedIn)
        api.failure = null
        model.save()
        assertEquals(PasswordChange("mala", "clave-nueva", "clave-nueva"), api.passwords.single())
        assertTrue(model.state.value.done)
    }

    @Test fun `eliminar la cuenta pide contraseña, o la palabra si entra con Google, y cierra la sesión`() = runTest {
        session.signIn(ana, "token")
        val model = DeleteAccountViewModel(api, session, PaymentFlow(api, FakeDocuments(), session, CoroutineScope(Dispatchers.Unconfined)))
        model.delete()
        assertEquals(setOf("password"), model.state.value.errors.keys)
        model.set("password", "clave-buena")
        model.delete()
        assertEquals(DeleteAccountRequest(password = "clave-buena"), api.deletions.single())
        assertEquals(SessionState.SignedOut(), session.state.value)

        session.signIn(ana.copy(hasPassword = false), "token")
        val google = DeleteAccountViewModel(api, session, PaymentFlow(api, FakeDocuments(), session, CoroutineScope(Dispatchers.Unconfined)))
        google.set("confirmacion", "eliminar")
        google.delete()
        assertEquals(DeleteAccountRequest(confirmation = "ELIMINAR"), api.deletions.last())
    }

    @Test fun `si la cuenta está en uso, se explica y no se cierra`() = runTest {
        session.signIn(ana, "token")
        api.failure = ApiException(409, "ACCOUNT_IN_USE", "Todavía tienes entradas por usar")
        val model = DeleteAccountViewModel(api, session, PaymentFlow(api, FakeDocuments(), session, CoroutineScope(Dispatchers.Unconfined))).apply { set("password", "clave-buena"); delete() }
        assertEquals(UiText.Plain("Todavía tienes entradas por usar"), model.state.value.failure)
        assertTrue(session.state.value is SessionState.SignedIn)
    }

    @Test fun `soporte se puede escribir con o sin cuenta`() = runTest {
        val visitor = SupportViewModel(api, session)
        assertEquals("", visitor.state.value["correo"])
        visitor.set("mensaje", "Corto")
        visitor.send()
        assertEquals(setOf("nombre", "correo", "mensaje"), visitor.state.value.errors.keys)

        session.signIn(ana, "token")
        val model = SupportViewModel(api, session)
        assertEquals("ana@cine.test", model.state.value["correo"])
        assertEquals("Sí", model.requests.value.single().answer)
        model.choose(SupportReason.CORRECTION)
        model.set("mensaje", "  Mi apellido está mal escrito.  ")
        model.send()
        assertEquals(SupportRequest("Ana Vera", "ana@cine.test", SupportReason.CORRECTION, "Mi apellido está mal escrito."), api.messages.single())
        assertTrue(model.state.value.done)
        assertNull(model.state.value.failure)
        assertFalse(model.state.value.busy)
    }

    @Test fun `al cerrarse la sesión, soporte olvida lo de esa cuenta`() = runTest {
        session.signIn(ana, "token")
        val model = SupportViewModel(api, session)
        assertEquals(1, model.requests.value.size)
        session.expire("token")
        assertTrue(model.requests.value.isEmpty())
        assertEquals("", model.state.value["correo"])
    }

    @Test fun `el aviso de sesión cerrada se da una vez`() = runTest {
        session.signIn(ana, "token")
        session.expire("token")
        assertEquals(SessionState.SignedOut(expired = true), session.state.value)
        session.acknowledge()
        assertEquals(SessionState.SignedOut(), session.state.value)
    }
}
