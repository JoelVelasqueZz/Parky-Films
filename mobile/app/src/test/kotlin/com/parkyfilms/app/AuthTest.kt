package com.parkyfilms.app

import com.parkyfilms.app.auth.ForgotPasswordViewModel
import com.parkyfilms.app.auth.GoogleAnswer
import com.parkyfilms.app.auth.LoginViewModel
import com.parkyfilms.app.auth.RegisterViewModel
import com.parkyfilms.app.common.UiText
import com.parkyfilms.core.data.account.AuthRepository
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.model.EmailRequest
import com.parkyfilms.core.model.GoogleNonce
import com.parkyfilms.core.model.GoogleToken
import com.parkyfilms.core.model.LoginRequest
import com.parkyfilms.core.model.Providers
import com.parkyfilms.core.model.RegisterRequest
import com.parkyfilms.core.model.SessionResponse
import com.parkyfilms.core.model.User
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

class AuthTest {
    @get:Rule val main = MainDispatcherRule()

    private val ana = User(7, "Ana Vera", "ana@cine.test")

    private inner class AuthApi : FakeApi() {
        var logins = mutableListOf<LoginRequest>()
        var registered: RegisterRequest? = null
        var gate: CompletableDeferred<Unit>? = null
        var failure: ApiException? = null
        var passwordRemoved = false
        var googleTokens = mutableListOf<String>()
        var asked: String? = null

        private suspend fun <T> reply(value: T): T { gate?.await(); failure?.let { throw it }; return answer(value) }

        override suspend fun providers() = Providers(google = true)
        override suspend fun login(body: LoginRequest): SessionResponse { logins += body; return reply(SessionResponse(ana, "token")) }
        override suspend fun register(body: RegisterRequest): SessionResponse { registered = body; return reply(SessionResponse(ana, "token")) }
        override suspend fun googleNonce() = reply(GoogleNonce("n-1", "cliente-web"))
        override suspend fun googleToken(body: GoogleToken): SessionResponse { googleTokens += body.idToken; return reply(SessionResponse(ana, "token", passwordRemoved)) }
        override suspend fun forgotPassword(body: EmailRequest) { asked = body.email; reply(Unit) }
        override suspend fun logout() = reply(Unit)
    }

    private val api = AuthApi()
    private val session = testSession()
    private val auth = AuthRepository(api, session)

    private fun login() = LoginViewModel(auth).apply { set("email", " ana@cine.test "); set("password", "clave-buena") }
    private fun register() = RegisterViewModel(auth).apply {
        set("nombre", "Ana Vera"); set("email", "ana@cine.test"); set("password", "clave-buena"); acceptTerms(true); declareAge(true)
    }

    @Test fun `entra, pide recordar la sesión y quita espacios del correo`() = runTest {
        val model = login().apply { signIn() }
        assertTrue(model.state.value.done)
        assertEquals(LoginRequest("ana@cine.test", "clave-buena", remember = true), api.logins.single())
        assertTrue(session.current() is SessionState.SignedIn)
    }

    @Test fun `no molesta al servidor con un formulario incompleto y marca cada campo`() = runTest {
        val model = LoginViewModel(auth).apply { set("email", "ana"); signIn() }
        assertEquals(setOf("email", "password"), model.state.value.errors.keys)
        assertTrue(api.logins.isEmpty())
        model.set("email", "ana@")
        assertEquals(setOf("password"), model.state.value.errors.keys)
    }

    @Test fun `dos toques seguidos envían una sola vez`() = runTest {
        api.gate = CompletableDeferred()
        val model = login().apply { signIn(); signIn() }
        assertTrue(model.state.value.busy)
        api.gate!!.complete(Unit)
        assertEquals(1, api.logins.size)
        assertFalse(model.state.value.busy)
    }

    @Test fun `una clave equivocada muestra el motivo del servidor y deja corregir`() = runTest {
        api.failure = ApiException(401, "INVALID_CREDENTIALS", "Credenciales incorrectas")
        val model = login().apply { signIn() }
        assertEquals(UiText.Plain("Credenciales incorrectas"), model.state.value.failure)
        assertEquals(" ana@cine.test ", model.state.value["email"])
        model.set("password", "otra")
        assertNull(model.state.value.failure)
    }

    @Test fun `registrarse pide aceptar los términos y declarar la edad`() = runTest {
        val model = register().apply { acceptTerms(false); declareAge(false); createAccount() }
        assertEquals(setOf("aceptaTerminos", "mayorDe15"), model.state.value.errors.keys)
        model.acceptTerms(true); model.declareAge(true); model.createAccount()
        assertTrue(model.state.value.done)
        assertTrue(api.registered!!.remember && api.registered!!.acceptsTerms && api.registered!!.over15)
        assertEquals(api.registered!!.password, api.registered!!.passwordAgain)
    }

    @Test fun `la contraseña va de 8 caracteres a 72 bytes, como en el servidor`() = runTest {
        for (bad in listOf("corta12", "ñ".repeat(37))) {
            assertEquals(setOf("password"), register().apply { set("password", bad); createAccount() }.state.value.errors.keys)
        }
        assertTrue(register().apply { set("password", "ñ".repeat(36)); createAccount() }.state.value.done)
    }

    @Test fun `los errores del servidor van a su campo`() = runTest {
        api.failure = ApiException(400, "INVALID_DATA", "Formato de email inválido", mapOf("email" to "Formato de email inválido"))
        val model = register().apply { createAccount() }
        assertEquals(UiText.Plain("Formato de email inválido"), model.state.value.errors["email"])
        assertNull(model.state.value.failure)
    }

    @Test fun `Google recibe el valor de un solo uso y su token vuelve a la API`() = runTest {
        var seen: GoogleNonce? = null
        val model = LoginViewModel(auth).apply { signInWithGoogle { seen = it; GoogleAnswer.Token("firmado") } }
        assertEquals(GoogleNonce("n-1", "cliente-web"), seen)
        assertEquals(listOf("firmado"), api.googleTokens)
        assertTrue(model.state.value.done)
    }

    @Test fun `cerrar la ventana de Google no es un error`() = runTest {
        val model = LoginViewModel(auth).apply { signInWithGoogle { GoogleAnswer.Cancelled } }
        assertNull(model.state.value.failure)
        assertFalse(model.state.value.busy)
        assertTrue(api.googleTokens.isEmpty())
    }

    @Test fun `si Google anuló la contraseña anterior, se avisa antes de seguir`() = runTest {
        api.passwordRemoved = true
        val model = LoginViewModel(auth).apply { signInWithGoogle { GoogleAnswer.Token("firmado") } }
        assertTrue(model.passwordRemoved.value)
        assertFalse(model.state.value.done)
        model.confirmPasswordRemoved()
        assertTrue(model.state.value.done)
    }

    @Test fun `recuperar la contraseña no revela si la cuenta existe`() = runTest {
        val model = ForgotPasswordViewModel(auth).apply { set("email", "nadie@cine.test"); send() }
        assertEquals("nadie@cine.test", api.asked)
        assertTrue(model.state.value.done)
    }

    @Test fun `cerrar sesión funciona aunque no haya conexión`() = runTest {
        login().signIn()
        api.offline = true
        auth.signOut()
        assertEquals(SessionState.SignedOut(), session.current())
    }
}
