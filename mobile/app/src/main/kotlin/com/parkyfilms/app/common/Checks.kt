package com.parkyfilms.app.common

import com.parkyfilms.app.R

private val EMAIL = Regex("""^[^\s@]+@[^\s@]+\.[^\s@]+$""")

fun checkEmail(email: String): UiText? = when {
    email.isBlank() -> UiText.Res(R.string.check_email_empty)
    !EMAIL.matches(email.trim()) -> UiText.Res(R.string.check_email)
    else -> null
}

fun checkName(name: String): UiText? = when (name.trim().length) {
    0 -> UiText.Res(R.string.check_name_empty)
    in 1..1, in 256..Int.MAX_VALUE -> UiText.Res(R.string.check_name)
    else -> null
}

/** Una contraseña nueva: lo mismo que pide el servidor */
fun checkNewPassword(password: String): UiText? = when {
    password.length < 8 -> UiText.Res(R.string.check_password_short)
    password.toByteArray().size > 72 -> UiText.Res(R.string.check_password_long)
    else -> null
}

/** Junta los campos que tienen algo mal */
fun problems(vararg checks: Pair<String, UiText?>): Map<String, UiText> = buildMap { for ((field, problem) in checks) problem?.let { put(field, it) } }
