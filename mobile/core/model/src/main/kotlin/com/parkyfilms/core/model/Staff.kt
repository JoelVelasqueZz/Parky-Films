@file:UseSerializers(DateSerializer::class, TimeSerializer::class, InstantSerializer::class)

package com.parkyfilms.core.model

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.UseSerializers

/** Un código leído o escrito, tal cual: lo interpreta el servidor */
@Serializable
data class CodeRequest(@SerialName("codigo") val code: String)

@Serializable
enum class CheckResult {
    @SerialName("valida") VALID,
    @SerialName("ya_usada") USED,
    @SerialName("temprano") EARLY,
    @SerialName("terminada") FINISHED,
    @SerialName("cancelada") CANCELLED,
    @SerialName("falsa") FAKE,
}

@Serializable
data class TicketShow(
    @SerialName("titulo") val title: String,
    @SerialName("clasificacion") val ageRating: String? = null,
    @SerialName("fecha") val date: LocalDate,
    @SerialName("hora") val time: LocalTime,
    @SerialName("sala") val room: String,
    @SerialName("formato") val format: String? = null,
    @SerialName("idioma") val language: String? = null,
) {
    /** Con «12+», «15+» y «18+» se comprueba la edad en la puerta */
    val minAge: Int? get() = ageRating?.takeIf { it.endsWith("+") }?.dropLast(1)?.toIntOrNull()
}

/** Lo que decide el servidor en la puerta. Sin datos de quién compró */
@Serializable
data class TicketCheck(
    /** Un resultado que esta versión no conoce nunca deja pasar */
    @SerialName("resultado") val result: CheckResult = CheckResult.FAKE,
    @SerialName("usadaEn") val usedAt: Instant? = null,
    @SerialName("personas") val people: Int = 0,
    @SerialName("tipos") val types: Map<TicketType, Int> = emptyMap(),
    @SerialName("asientos") val seats: List<String> = emptyList(),
    @SerialName("funcion") val show: TicketShow? = null,
    /** Es de una compra solo de snacks */
    @SerialName("soloBar") val onlyBar: Boolean = false,
) {
    /** Las tarifas reducidas se comprueban con documento */
    val reducedFare: Boolean get() = types.any { (type, count) -> type != TicketType.ADULT && count > 0 }
}

/** Una función de hoy, con cuánta gente ha entrado */
@Serializable
data class TodayShow(
    val id: String,
    @SerialName("peliculaTitulo") val title: String,
    @SerialName("clasificacion") val ageRating: String? = null,
    @SerialName("fecha") val date: LocalDate,
    @SerialName("hora") val time: LocalTime,
    @SerialName("sala") val room: String,
    @SerialName("formato") val format: String,
    @SerialName("idioma") val language: String? = null,
    @SerialName("estado") val state: String? = null,
    @SerialName("terminada") val finished: Boolean = false,
    @SerialName("vendidas") val sold: Int,
    @SerialName("ingresadas") val entered: Int,
) {
    val cancelled: Boolean get() = state == "cancelada"
}

/** Qué pasó al leer una compra en el bar */
@Serializable
enum class BarScanned {
    @SerialName("iniciado") STARTED,
    @SerialName("preparando") PREPARING,
    @SerialName("listo") READY,
    @SerialName("entregado") DELIVERED,
    @SerialName("no_retirado") NOT_COLLECTED,
    @SerialName("otro_dia") OTHER_DAY,
    @SerialName("cancelada") CANCELLED,
    @SerialName("sin_snacks") NO_SNACKS,
    @SerialName("falsa") FAKE,
}

@Serializable
data class BarCheck(
    /** Un resultado que esta versión no conoce nunca manda a preparar */
    @SerialName("resultado") val result: BarScanned = BarScanned.FAKE,
    @SerialName("pedido") val order: BarOrder? = null,
)
