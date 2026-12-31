package com.parkyfilms.core.model

import java.text.Normalizer
import java.time.LocalDate
import java.time.LocalDateTime

/** Una película con las funciones del próximo día en que se puede ver */
data class BillboardEntry(val movie: Movie, val day: LocalDate?, val showtimes: List<Showtime>)

/** La cartelera en el orden en que se puede ver cada película. [now] es la hora del cine */
fun billboard(movies: List<Movie>, showtimes: List<Showtime>, now: LocalDateTime): List<BillboardEntry> {
    val upcoming = showtimes.filter { it.startsAt > now }.groupBy { it.movieId }
    return movies.map { movie ->
        val own = upcoming[movie.id].orEmpty()
        val day = own.minOfOrNull { it.date }
        BillboardEntry(movie, day, own.filter { it.date == day }.sortedBy { it.time })
    }.sortedBy { it.day ?: LocalDate.MAX }
}

data class FormatGroup(val format: String, val language: String?, val showtimes: List<Showtime>) {
    val fromPrice: Double get() = showtimes.minOf { it.price }
}

private val FORMATS = listOf("2D", "3D", "IMAX", "4DX", "ScreenX")

fun formatGroups(showtimes: List<Showtime>): List<FormatGroup> = showtimes
    .groupBy { it.format to it.language }
    .map { (key, list) -> FormatGroup(key.first, key.second, list.sortedBy { it.time }) }
    .sortedWith(compareBy({ FORMATS.indexOf(it.format).let { i -> if (i < 0) FORMATS.size else i } }, { it.language }))

private val MARKS = Regex("\\p{M}+")
private fun String.plain() = Normalizer.normalize(this, Normalizer.Form.NFD).replace(MARKS, "").lowercase().trim()

fun Movie.matches(query: String): Boolean = query.plain().let { it in title.plain() || it in director.orEmpty().plain() }
