package com.parkyfilms.core.demo

import com.parkyfilms.core.model.*
import java.time.Duration
import java.time.Instant
import java.time.LocalTime

/** La persona ficticia con la que se entra, y lo que ya hizo en el cine antes de abrir la demo */
internal class DemoSeed(private val catalog: DemoCatalog, private val cinema: DemoCinema) {
    private val EVENING = LocalTime.of(17, 0)

    fun create(now: Instant): DemoState {
        val today = now.atCinema().toLocalDate()
        var state = DemoState(
            openedAt = now,
            user = User(1, "Elena Torres", "elena@example.com", hasPassword = false),
            account = Account(
                lastName = "Andrade", birthDate = today.minusYears(29).minusDays(24),
                tastes = Tastes(listOf("Ciencia Ficción", "Aventura"), "IMAX"), permissions = Permissions(recommendations = true),
                cards = listOf(SavedCard(1, "Visa", "4242", 11, today.year + 3)), termsAccepted = true,
            ),
            favorites = listOf(movie("Duna").id, movie("Toy Story").id),
            giftYear = today.minusDays(24).year,
        ).move(PointsKind.EARNED, catalog.rates.welcomePoints, "Puntos de bienvenida", now.minus(Duration.ofDays(70)))

        state = state
            .visit(now, 52, "La Odisea", listOf(ADULT, ADULT), snack("Combo para dos"))
            .visit(now, 41, "Toy Story 5", listOf(ADULT, ADULT, CHILD, CHILD), snack("Combo familiar"))
            .visit(now, 33, "Spider-Man", listOf(ADULT, ADULT), snack("Combo para dos"))
            .move(PointsKind.EARNED, 200, "Regalo de cumpleaños", now.minus(Duration.ofDays(24)))
            .visit(now, 19, "Yo soy Rocky", listOf(ADULT, SENIOR), snack("Canguil clásico", size = 2))
            .visit(now, 16, "El gato con sombrero", listOf(ADULT, CHILD))
            .let { cinema.cancel(it, it.orders.last(), now.minus(Duration.ofDays(17))) }
            .visit(now, 11, "Hechizo: Bienvenidos", listOf(ADULT, ADULT, CHILD), snack("Combo infantil"), snack("Combo para dos"))
            .visit(now, 4, "Duna", listOf(ADULT, ADULT), snack("Combo para dos"))
            .let { cinema.redeem(it, catalog.data.rewards.first { reward -> reward.name == "Café" }, now.minus(Duration.ofDays(3))) }
            // Lo que está por usarse: una entrada para mañana y un pedido del bar para hoy
            .visit(now, -1, "Avengers", listOf(ADULT, ADULT), snack("Combo para dos"), snack("Canguil mixto", size = 1))
        val snacks = listOf(snack("Nachos con queso"), snack("Limonada", size = 1))
        state = cinema.sell(state, cinema.pricing.quote(null, emptyList(), snacks, 0, state.balance, today), null, TEST_CARD, now.minus(Duration.ofMinutes(50)), today).first

        val seen = movie("La Odisea")
        return state.copy(
            reviews = listOf(
                Review(
                    900, state.user.id, Review.MOVIE, seen.id, "Para verla en la pantalla más grande", "Fuimos sin saber mucho y salimos hablando de ella todo el camino. El mar se oye por todos lados.",
                    5, now.minus(Duration.ofDays(50)), author = state.user.name, movie = seen.title, poster = seen.poster, likes = 6,
                ),
            ),
        )
    }

    /** Una compra para una función de la noche, [daysAgo] días atrás, pagada dos días antes de ir */
    private fun DemoState.visit(now: Instant, daysAgo: Long, title: String, people: List<TicketType>, vararg snacks: CartLine): DemoState {
        val date = now.atCinema().toLocalDate().minusDays(daysAgo)
        val film = movie(title)
        val shows = catalog.shows(date).filter { it.slot.movieId == film.id }.sortedBy { it.slot.time }
        // Con gente alrededor, como en cualquier función
        val (show, seats) = shows.sortedBy { it.slot.time < EVENING }.let { all ->
            all.firstNotNullOfOrNull { show -> together(show, people.size)?.let { show to it } } ?: all.last().let { show -> show to catalog.seats(show).filter { it.available }.take(people.size) }
        }
        val held = cinema.hold(show, seats.zip(people), now)
        val bought = minOf(show.startsAt.atZone(CINEMA_ZONE).toInstant().minus(Duration.ofDays(2)), now.minus(Duration.ofHours(3)))
        val quote = cinema.pricing.quote(held.showtime, cinema.priced(show, held.seats), snacks.toList(), 0, balance, date)
        return cinema.sell(this, quote, held, TEST_CARD, bought, date).first
    }

    /** Asientos libres y seguidos, lo más al centro posible */
    private fun together(show: Show, count: Int): List<Seat>? = catalog.seats(show).filter { !it.vip }.groupBy { it.row }.values
        .flatMap { row -> row.windowed(count) }.filter { group -> group.all { it.available } }
        .minByOrNull { group -> kotlin.math.abs(group.map { it.number }.average() - 5.5) + kotlin.math.abs(group.first().id / 100 - 3) }

    private fun movie(title: String): Movie = catalog.data.movies.first { it.title.startsWith(title) }

    private fun snack(name: String, quantity: Int = 1, size: Int? = null): CartLine {
        val product = catalog.data.products.first { it.name == name }
        return CartLine(product.id, quantity, size?.let { product.sizes[it].id })
    }

    private companion object {
        val ADULT = TicketType.ADULT
        val CHILD = TicketType.CHILD
        val SENIOR = TicketType.SENIOR
        const val TEST_CARD = "Tarjeta de prueba"
    }
}
