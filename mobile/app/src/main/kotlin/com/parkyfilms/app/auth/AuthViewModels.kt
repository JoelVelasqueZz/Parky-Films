package com.parkyfilms.app.auth

import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.common.FormViewModel
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.checkEmail
import com.parkyfilms.app.common.checkName
import com.parkyfilms.app.common.checkNewPassword
import com.parkyfilms.app.common.problems
import com.parkyfilms.core.data.account.AuthRepository
import com.parkyfilms.core.model.GoogleNonce
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Lo que contestó la ventana de Google */
sealed interface GoogleAnswer {
    data class Token(val idToken: String) : GoogleAnswer
    data object Cancelled : GoogleAnswer
    data object NoAccount : GoogleAnswer
    data object Unavailable : GoogleAnswer
}

/** Entrar con Google está en las dos pantallas: iniciar sesión y crear cuenta */
abstract class GoogleFormViewModel(protected val auth: AuthRepository, initial: Map<String, String>) : FormViewModel(initial) {
    private val google = MutableStateFlow(false)
    val offersGoogle: StateFlow<Boolean> = google.asStateFlow()

    private val removed = MutableStateFlow(false)
    val passwordRemoved: StateFlow<Boolean> = removed.asStateFlow()

    init { viewModelScope.launch { google.value = auth.offersGoogle() } }

    fun signInWithGoogle(ask: suspend (GoogleNonce) -> GoogleAnswer) = submit({ emptyMap() }) {
        when (val answer = ask(auth.googleNonce())) {
            is GoogleAnswer.Token -> {
                removed.value = auth.loginWithGoogle(answer.idToken)
                !removed.value
            }
            GoogleAnswer.Cancelled -> false
            GoogleAnswer.NoAccount -> fail(R.string.google_no_account)
            GoogleAnswer.Unavailable -> fail(R.string.google_unavailable)
        }
    }

    private fun fail(text: Int): Boolean {
        mutable.update { it.copy(failure = UiText.Res(text)) }
        return false
    }

    fun confirmPasswordRemoved() {
        removed.value = false
        mutable.update { it.copy(done = true) }
    }
}

@HiltViewModel
class LoginViewModel @Inject constructor(auth: AuthRepository) : GoogleFormViewModel(auth, mapOf("email" to "", "password" to "")) {
    fun signIn() = submit({
        problems("email" to checkEmail(it["email"]), "password" to UiText.Res(R.string.check_password_empty).takeIf { _ -> it["password"].isEmpty() })
    }) {
        auth.login(it["email"].trim(), it["password"])
        true
    }
}

@HiltViewModel
class RegisterViewModel @Inject constructor(auth: AuthRepository) :
    GoogleFormViewModel(auth, mapOf("nombre" to "", "email" to "", "password" to "", "aceptaTerminos" to "", "mayorDe15" to "")) {

    fun acceptTerms(on: Boolean) = set("aceptaTerminos", if (on) YES else "")
    fun declareAge(on: Boolean) = set("mayorDe15", if (on) YES else "")

    fun createAccount() = submit({
        problems(
            "nombre" to checkName(it["nombre"]),
            "email" to checkEmail(it["email"]),
            "password" to checkNewPassword(it["password"]),
            "aceptaTerminos" to UiText.Res(R.string.check_terms).takeIf { _ -> it["aceptaTerminos"] != YES },
            "mayorDe15" to UiText.Res(R.string.check_age).takeIf { _ -> it["mayorDe15"] != YES },
        )
    }) {
        auth.register(it["nombre"].trim(), it["email"].trim(), it["password"])
        true
    }

    companion object { const val YES = "1" }
}

@HiltViewModel
class ForgotPasswordViewModel @Inject constructor(private val auth: AuthRepository) : FormViewModel(mapOf("email" to "")) {
    fun send() = submit({ problems("email" to checkEmail(it["email"])) }) {
        auth.requestNewPassword(it["email"].trim())
        true
    }
}
