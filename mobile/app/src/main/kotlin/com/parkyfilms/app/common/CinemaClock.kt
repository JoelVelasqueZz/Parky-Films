package com.parkyfilms.app.common

import com.parkyfilms.core.model.CINEMA_ZONE
import java.time.LocalDate
import java.time.LocalDateTime

/** La hora en el cine */
fun interface CinemaClock {
    fun now(): LocalDateTime
}

val CinemaClock.today: LocalDate get() = now().toLocalDate()

val SystemCinemaClock = CinemaClock { LocalDateTime.now(CINEMA_ZONE) }
