package com.parkyfilms.core.model

import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToLong

private val SPANISH: Locale = Locale.forLanguageTag("es-EC")
private val DAY = DateTimeFormatter.ofPattern("EEEE d 'de' MMMM", SPANISH)
private val DATE = DateTimeFormatter.ofPattern("d 'de' MMMM 'de' yyyy", SPANISH)
private val WEEKDAY = DateTimeFormatter.ofPattern("EEE", SPANISH)
private val MONTH = DateTimeFormatter.ofPattern("MMM", SPANISH)
private val CLOCK = DateTimeFormatter.ofPattern("HH:mm", SPANISH)

/** El cine está en Ecuador: sus horas no cambian aunque el teléfono viaje */
val CINEMA_ZONE: ZoneId = ZoneId.of("America/Guayaquil")

fun Instant.atCinema(): LocalDateTime = LocalDateTime.ofInstant(this, CINEMA_ZONE)

fun money(amount: Double): String = String.format(Locale.US, "$%.2f", amount)

fun clock(time: LocalTime): String = CLOCK.format(time)

/** «jueves 31 de diciembre» */
fun longDay(day: LocalDate): String = DAY.format(day)

/** «31 de diciembre de 2026», para lo que pudo ser hace tiempo */
fun dateWithYear(day: LocalDate): String = DATE.format(day)

fun shortWeekday(day: LocalDate): String = WEEKDAY.format(day).trimEnd('.')

fun shortMonth(day: LocalDate): String = MONTH.format(day).trimEnd('.')

/** Para empezar una línea: «Hoy», «Mañana» o «Viernes 1 de enero» */
fun dayName(day: LocalDate, today: LocalDate): String = when (day) {
    today -> "Hoy"
    today.plusDays(1) -> "Mañana"
    else -> longDay(day).replaceFirstChar { it.titlecase(SPANISH) }
}

/** Dentro de una frase: «hoy», «mañana» o «el viernes 1 de enero» */
fun dayInText(day: LocalDate, today: LocalDate): String = when (day) {
    today -> "hoy"
    today.plusDays(1) -> "mañana"
    else -> "el ${longDay(day)}"
}

fun duration(minutes: Int): String {
    val hours = minutes / 60
    val rest = minutes % 60
    return listOfNotNull("$hours h".takeIf { hours > 0 }, "$rest min".takeIf { rest > 0 || hours == 0 }).joinToString(" ")
}

/** Para mostrar mientras se elige: lo que se cobra lo calcula el servidor al reservar */
fun ticketPrice(seatPrice: Double, type: TicketType, rates: Rates): Double {
    val percent = when (type) {
        TicketType.ADULT -> 100
        TicketType.CHILD -> rates.childPercent
        TicketType.SENIOR -> rates.seniorPercent
        TicketType.DISABILITY -> rates.disabilityPercent
    }.coerceAtMost(100)
    return ((seatPrice * 100).roundToLong() * percent / 100.0).roundToLong() / 100.0
}
