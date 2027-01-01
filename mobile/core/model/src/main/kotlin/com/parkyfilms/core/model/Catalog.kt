@file:UseSerializers(DateSerializer::class, TimeSerializer::class)

package com.parkyfilms.core.model

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.UseSerializers

@Serializable
data class Movie(
    val id: Int,
    @SerialName("titulo") val title: String,
    @SerialName("sinopsis") val synopsis: String? = null,
    val poster: String? = null,
    @SerialName("genero") val genre: String? = null,
    @SerialName("duracionMinutos") val minutes: Int? = null,
    @SerialName("clasificacion") val ageRating: String? = null,
    val rating: Double? = null,
    val director: String? = null,
    /** Identificador del video en YouTube */
    val trailer: String? = null,
)

@Serializable
data class UpcomingMovie(
    val id: Int,
    @SerialName("titulo") val title: String,
    @SerialName("sinopsis") val synopsis: String? = null,
    val poster: String? = null,
    @SerialName("genero") val genre: String? = null,
    @SerialName("duracionMinutos") val minutes: Int? = null,
    @SerialName("clasificacion") val ageRating: String? = null,
    val director: String? = null,
    val trailer: String? = null,
    @SerialName("actores") val cast: List<String> = emptyList(),
    @SerialName("fechaEstreno") val releaseDate: LocalDate? = null,
    /** La película de la cartelera, si ya tiene funciones */
    @SerialName("peliculaId") val movieId: Int? = null,
    @SerialName("preventa") val presale: Boolean = false,
)

@Serializable
data class Showtime(
    val id: String,
    @SerialName("peliculaId") val movieId: Int,
    @SerialName("fecha") val date: LocalDate,
    @SerialName("hora") val time: LocalTime,
    @SerialName("horaFin") val endTime: LocalTime? = null,
    @SerialName("sala") val room: String,
    @SerialName("precio") val price: Double,
    @SerialName("asientosDisponibles") val seatsLeft: Int,
    @SerialName("formato") val format: String,
    @SerialName("idioma") val language: String? = null,
) {
    val startsAt: LocalDateTime get() = date.atTime(time)
    val soldOut: Boolean get() = seatsLeft <= 0
    val fewSeats: Boolean get() = seatsLeft in 1..FEW_SEATS

    companion object {
        const val FEW_SEATS = 10
    }
}

/** Una función con lo que hace falta para vender sus asientos */
@Serializable
data class ShowtimeDetail(
    val id: String,
    @SerialName("peliculaId") val movieId: Int,
    @SerialName("peliculaTitulo") val movieTitle: String,
    @SerialName("peliculaPoster") val poster: String? = null,
    @SerialName("fecha") val date: LocalDate,
    @SerialName("hora") val time: LocalTime,
    @SerialName("sala") val room: String,
    @SerialName("precio") val price: Double,
    @SerialName("formato") val format: String,
    @SerialName("idioma") val language: String? = null,
    @SerialName("clasificacion") val ageRating: String? = null,
    @SerialName("empezada") val started: Boolean = false,
    @SerialName("promociones") val promotions: List<ShowtimePromotion> = emptyList(),
) {
    /** El servidor no vende entradas de niño para estas películas */
    val adultsOnly: Boolean get() = ageRating == "15+" || ageRating == "18+"
}

@Serializable
data class AgeRating(
    val id: String,
    @SerialName("nombre") val name: String,
    @SerialName("explicacion") val explanation: String,
)

@Serializable
data class CatalogInfo(
    @SerialName("clasificaciones") val ageRatings: List<AgeRating> = emptyList(),
    @SerialName("formatos") val formats: List<FormatInfo> = emptyList(),
)

@Serializable
data class FormatInfo(
    val id: String,
    @SerialName("nombre") val name: String,
    @SerialName("explicacion") val explanation: String,
)

@Serializable
data class Seat(
    val id: Int,
    @SerialName("fila") val row: String,
    @SerialName("numero") val number: Int,
    @SerialName("esVip") val vip: Boolean = false,
    @SerialName("estaOcupado") val sold: Boolean = false,
    @SerialName("estaReservado") val held: Boolean = false,
    @SerialName("estaDeshabilitado") val disabled: Boolean = false,
    @SerialName("precio") val price: Double,
) {
    val name: String get() = "$row$number"
    val taken: Boolean get() = sold || held
    val available: Boolean get() = !taken && !disabled
}

/** Lo que el cine configura. Sirve para mostrar: lo que se cobra lo calcula el servidor */
@Serializable
data class Rates(
    @SerialName("puntosPorDolar") val pointsPerDollar: Int = 1,
    @SerialName("puntosBienvenida") val welcomePoints: Int = 50,
    @SerialName("compraMaxEntradas") val maxTickets: Int = 10,
    @SerialName("reservaMinutos") val holdMinutes: Int = 10,
    @SerialName("cancelacionMinutos") val cancellationMinutes: Int = 60,
    @SerialName("entradaNinoPorcentaje") val childPercent: Int = 75,
    @SerialName("entradaTerceraEdadPorcentaje") val seniorPercent: Int = 50,
    @SerialName("entradaDiscapacidadPorcentaje") val disabilityPercent: Int = 50,
    @SerialName("impuestoPorcentaje") val taxPercent: Double = 8.0,
    @SerialName("cargoServicioPorcentaje") val servicePercent: Double = 5.0,
)
