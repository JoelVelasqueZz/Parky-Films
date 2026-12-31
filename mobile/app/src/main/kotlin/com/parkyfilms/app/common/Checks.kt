package com.parkyfilms.app.common

import com.parkyfilms.app.R
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeParseException
import java.time.format.ResolverStyle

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

private val PHONE = Regex("""^\+?[\d\s()-]{7,20}$""")

fun checkPhone(phone: String): UiText? = if (phone.isBlank() || PHONE.matches(phone.trim())) null else UiText.Res(R.string.check_phone)

private val BIRTH_DATE = DateTimeFormatter.ofPattern("d/M/uuuu").withResolverStyle(ResolverStyle.STRICT)

/** «9/5/2000», o `null` si esa fecha no existe */
fun parseDate(text: String): LocalDate? = try { LocalDate.parse(text.trim(), BIRTH_DATE) } catch (_: DateTimeParseException) { null }

fun writeDate(date: LocalDate): String = "%02d/%02d/%d".format(date.dayOfMonth, date.monthValue, date.year)

/** Junta los campos que tienen algo mal */
fun problems(vararg checks: Pair<String, UiText?>): Map<String, UiText> = buildMap { for ((field, problem) in checks) problem?.let { put(field, it) } }
