package com.parkyfilms.core.model

import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ScheduleTest {
    private val today = LocalDate.of(2026, 12, 30)
    private fun at(time: String) = today.atTime(LocalTime.parse(time))
    private fun movie(id: Int, title: String = "Película $id", genre: String = "Drama") = Movie(id, title, genre = genre)
    private fun show(movie: Int, day: LocalDate, time: String, format: String = "2D", language: String = "doblada", price: Double = 5.5, left: Int = 40) =
        Showtime("$movie-$day-$time-$format", movie, day, LocalTime.parse(time), room = "Sala 1", price = price, seatsLeft = left, format = format, language = language)

    @Test fun `cada película muestra las funciones de hoy que no han empezado`() {
        val list = billboard(listOf(movie(1)), listOf(show(1, today, "15:00"), show(1, today, "19:50"), show(1, today.plusDays(1), "11:00")), at("16:00"))
        assertEquals(today, list.single().day)
        assertEquals(listOf("19:50"), list.single().showtimes.map { it.time.toString() })
    }

    @Test fun `si hoy ya no queda nada, muestra el próximo día con funciones`() {
        val list = billboard(listOf(movie(1)), listOf(show(1, today, "15:00"), show(1, today.plusDays(1), "19:00"), show(1, today.plusDays(1), "11:00")), at("23:00"))
        assertEquals(today.plusDays(1), list.single().day)
        assertEquals(listOf("11:00", "19:00"), list.single().showtimes.map { it.time.toString() })
    }

    @Test fun `las que se ven antes van primero y las que no tienen funciones, al final`() {
        val shows = listOf(show(2, today.plusDays(2), "12:00"), show(3, today, "20:00"), show(4, today, "21:00"))
        val list = billboard(listOf(movie(1), movie(2), movie(3), movie(4)), shows, at("10:00"))
        assertEquals(listOf(3, 4, 2, 1), list.map { it.movie.id })
        assertNull(list.last().day)
    }

    @Test fun `la ficha agrupa por formato e idioma, con el precio más bajo`() {
        val shows = listOf(
            show(1, today, "21:00", "3D", price = 6.5), show(1, today, "18:00", price = 5.5),
            show(1, today, "15:00", price = 4.0), show(1, today, "16:00", language = "subtitulada"),
        )
        val groups = formatGroups(shows)
        assertEquals(listOf("2D doblada", "2D subtitulada", "3D doblada"), groups.map { "${it.format} ${it.language}" })
        assertEquals(4.0, groups[0].fromPrice, 0.0)
        assertEquals(listOf("15:00", "18:00"), groups[0].showtimes.map { it.time.toString() })
    }

    @Test fun `busca sin importar tildes ni mayúsculas, también por director`() {
        val movies = listOf(movie(1, "El árbol del Ñandú"), movie(2, "Duna").copy(director = "Denis Villeneuve"))
        assertTrue(movies[0].matches("ARBOL"))
        assertTrue(movies[0].matches(" nandu "))
        assertTrue(movies[1].matches("villeneuve"))
        assertTrue(!movies[1].matches("arbol"))
        assertTrue(movies[1].matches(""))
    }

    @Test fun `los días se dicen como los diría una persona`() {
        assertEquals("Hoy", dayName(today, today))
        assertEquals("Mañana", dayName(today.plusDays(1), today))
        assertEquals("Viernes 1 de enero", dayName(LocalDate.of(2027, 1, 1), today))
        assertEquals("hoy", dayInText(today, today))
        assertEquals("el viernes 1 de enero", dayInText(LocalDate.of(2027, 1, 1), today))
        assertEquals("vie", shortWeekday(LocalDate.of(2027, 1, 1)))
    }

    @Test fun `precios y duraciones`() {
        assertEquals("$5.50", money(5.5))
        assertEquals("$1234.00", money(1234.0))
        assertEquals("2 h 30 min", duration(150))
        assertEquals("2 h", duration(120))
        assertEquals("45 min", duration(45))
    }

    @Test fun `el precio con descuento se redondea al centavo, como en el servidor`() {
        assertEquals(4.13, ticketPrice(5.5, TicketType.CHILD, Rates()), 0.0)
        assertEquals(2.75, ticketPrice(5.5, TicketType.SENIOR, Rates()), 0.0)
        assertEquals(5.5, ticketPrice(5.5, TicketType.ADULT, Rates()), 0.0)
    }

    @Test fun `la hora del cine no depende de la del teléfono`() {
        assertEquals(LocalDateTime.of(2026, 12, 31, 18, 50), java.time.Instant.parse("2026-12-31T23:50:00Z").atCinema())
    }
}
