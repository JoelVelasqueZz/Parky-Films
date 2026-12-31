package com.parkyfilms.app.tickets

import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.common.BitMatrix
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import com.parkyfilms.core.model.Ticket
import java.time.Duration
import java.time.Instant

/** Cuánto falta para la función, sin segundos que distraigan */
sealed interface Countdown {
    data object Started : Countdown
    data class Minutes(val minutes: Int) : Countdown
    data class Hours(val hours: Int, val minutes: Int) : Countdown
    data class Days(val days: Int) : Countdown
}

fun countdown(startsAt: Instant, now: Instant): Countdown {
    val seconds = Duration.between(now, startsAt).seconds
    if (seconds <= 0) return Countdown.Started
    val minutes = ((seconds + 59) / 60).toInt()
    return when {
        minutes < 60 -> Countdown.Minutes(minutes)
        minutes < 24 * 60 -> Countdown.Hours(minutes / 60, minutes % 60)
        else -> Countdown.Days(minutes / (24 * 60))
    }
}

/** Desde cuándo la entrada ocupa sitio en la cartelera: es cuando se va camino al cine */
private val AT_HAND = Duration.ofHours(1)
/** Sin conexión no se sabe cuándo termina: es lo mismo que supone el servidor */
private val LONGEST = Duration.ofHours(3)

/** La primera sin usar que está por empezar o ya empezó */
fun nextTicket(tickets: List<Ticket>, now: Instant): Ticket? = tickets
    .filter { it.usedAt == null && it.startsAt.plus(LONGEST) > now }
    .minByOrNull { it.startsAt }

/** La que se muestra en la cartelera. Un cambio del cine se avisa aunque falten días */
fun ticketAtHand(tickets: List<Ticket>, now: Instant): Ticket? =
    tickets.find { it.changePending } ?: nextTicket(tickets, now)?.takeIf { it.startsAt <= now.plus(AT_HAND) }

data class Reminder(val orderId: String, val at: Instant)

private fun Ticket.remindAt(minutes: Int): Instant = startsAt.minus(Duration.ofMinutes(minutes.toLong()))

/** @param minutes con cuánta anticipación avisar; `null` si la persona no quiere avisos */
fun remindersFor(tickets: List<Ticket>, minutes: Int?, now: Instant): List<Reminder> {
    if (minutes == null) return emptyList()
    return tickets.filter { it.usedAt == null }.map { Reminder(it.orderId, it.remindAt(minutes)) }.filter { it.at > now }.sortedBy { it.at }
}

/**
 * Las entradas de las que toca avisar ahora: las previstas desde [planned], si siguen valiendo y a la misma hora.
 *
 * @param known lo que había en el teléfono al programar el aviso
 * @param fresh lo que dice el servidor ahora
 */
fun dueNow(known: List<Ticket>, fresh: List<Ticket>, planned: Instant, minutes: Int, now: Instant): List<Ticket> {
    val expected = known.filter { it.remindAt(minutes) in planned..now }.map { it.orderId }.toSet()
    return fresh.filter { it.orderId in expected && it.usedAt == null && it.remindAt(minutes) <= now && it.startsAt > now }
}

/** Con el margen blanco que los lectores necesitan alrededor */
fun qrMatrix(content: String): BitMatrix =
    QRCodeWriter().encode(content, BarcodeFormat.QR_CODE, 0, 0, mapOf(EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M, EncodeHintType.MARGIN to 4))
