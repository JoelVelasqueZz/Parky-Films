package com.parkyfilms.core.data.account

import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.model.EmailRequest
import com.parkyfilms.core.model.GoogleNonce
import com.parkyfilms.core.model.GoogleToken
import com.parkyfilms.core.model.LoginRequest
import com.parkyfilms.core.model.RegisterRequest
import com.parkyfilms.core.model.SessionResponse
import java.io.IOException
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class AuthRepository @Inject constructor(private val api: ParkyApi, private val session: SessionStore) {
    val state = session.state

    /** Si no se puede preguntar, no se ofrece */
    suspend fun offersGoogle(): Boolean = try { api.providers().google } catch (_: IOException) { false }

    suspend fun login(email: String, password: String) = open(api.login(LoginRequest(email, password, remember = true)))

    suspend fun register(name: String, email: String, password: String) =
        open(api.register(RegisterRequest(name, email, password, password, acceptsTerms = true, over15 = true, remember = true)))

    suspend fun googleNonce(): GoogleNonce = api.googleNonce()

    /** Devuelve si la contraseña que tenía la cuenta dejó de servir */
    suspend fun loginWithGoogle(idToken: String): Boolean = api.googleToken(GoogleToken(idToken)).also { open(it) }.passwordRemoved

    suspend fun requestNewPassword(email: String) = api.forgotPassword(EmailRequest(email))

    /** Se cierra en el teléfono aunque el servidor no conteste: allí vence sola */
    suspend fun signOut() {
        try { api.logout() } catch (_: IOException) { }
        session.signOut()
    }

    private suspend fun open(response: SessionResponse) = session.signIn(response.user, response.token)
}
