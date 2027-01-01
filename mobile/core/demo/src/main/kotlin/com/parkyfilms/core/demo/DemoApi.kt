package com.parkyfilms.core.demo

import com.parkyfilms.core.data.network.Envelope
import com.parkyfilms.core.data.network.Page
import com.parkyfilms.core.data.network.Pagination
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.network.ReviewPage
import com.parkyfilms.core.model.*
import java.io.File
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/**
 * Un Parky Films dentro del teléfono: contesta lo mismo que la API, con datos de ejemplo y sin salir a internet.
 *
 * @param data el contenido de `demo.json`
 * @param file dónde se guarda lo que haga la persona
 */
fun demoApi(data: () -> String, file: File): ParkyApi = DemoApi(data, file)

internal class DemoApi(data: () -> String, file: File, private val bankTime: Long = 1200, private val now: () -> Instant = Instant::now) : NotInDemo() {
    private val catalog by lazy { DemoCatalog(data()) }
    private val cinema by lazy { DemoCinema(catalog) }
    private val store by lazy { DemoStore(file) { DemoSeed(catalog, cinema).create(now()) } }
    private val lock = Mutex()
    private val today: LocalDate get() = now().atCinema().toLocalDate()

    private suspend fun <T> read(block: DemoState.() -> T): T = withContext(Dispatchers.IO) { lock.withLock { store.state.block() } }

    /** Una cosa a la vez, como las transacciones del servidor */
    private suspend fun change(block: DemoState.() -> DemoState): DemoState = withContext(Dispatchers.IO) {
        lock.withLock { store.state.block().also(store::update) }
    }

    // ---------- Cartelera ----------

    override suspend fun movies(): List<Movie> = read { catalog.data.movies }

    override suspend fun showtimes(): List<Showtime> = read {
        val start = now().atCinema()
        (0L until DAYS).flatMap { catalog.shows(start.toLocalDate().plusDays(it)) }.filter { it.startsAt > start }.map { show ->
            val slot = show.slot
            Showtime(show.id, slot.movieId, show.date, slot.time, slot.endTime, slot.room, slot.price, seatsOf(show).count { it.available }, slot.format, slot.language)
        }.sortedBy { it.startsAt }
    }

    override suspend fun showtimesOf(movieId: Int): List<Showtime> = showtimes().filter { it.movieId == movieId }

    /** Los que ya debieron estrenarse siguen ahí, sin una fecha que dejó de ser cierta */
    override suspend fun upcoming(): List<UpcomingMovie> = read {
        catalog.data.upcoming.map { film -> if (film.releaseDate?.isAfter(today) == true) film else film.copy(releaseDate = null) }
    }

    override suspend fun catalogInfo(): CatalogInfo = read { catalog.data.info }

    override suspend fun showtime(id: String): ShowtimeDetail = read {
        val show = find(id)
        val movie = catalog.movie(show.slot.movieId)!!
        ShowtimeDetail(
            show.id, movie.id, movie.title, movie.poster, show.date, show.slot.time, show.slot.room, show.slot.price, show.slot.format, show.slot.language, movie.ageRating,
            started = show.startsAt <= now().atCinema(),
            promotions = cinema.pricing.offers(show.date, show.slot.time, show.slot.format).map { ShowtimePromotion(it.name, it.summary) },
        )
    }

    override suspend fun seats(showtimeId: String): List<Seat> = read { seatsOf(find(showtimeId)) }

    override suspend fun products(): List<Product> = read { catalog.data.products }

    override suspend fun promotions(): List<Promotion> = read {
        val local = now().atCinema()
        catalog.data.promotions.map { Promotion(it.key, it.kind, it.name, it.summary, it.description, it.days, cinema.pricing.worksNow(it, local.toLocalDate(), local.toLocalTime())) }
    }

    override suspend fun rates(): Rates = read { catalog.rates }

    override suspend fun legal(): Legal = read {
        val notice = LegalSection("En esta demostración", listOf("Nada de lo que haces sale de este teléfono: la app no tiene permiso para usar internet. Se guarda aquí y se borra al desinstalarla. Lo demás de este texto es el de la versión completa."))
        catalog.data.legal.let { it.copy(privacy = it.privacy.copy(sections = listOf(notice) + it.privacy.sections)) }
    }

    /** Primero los géneros y el formato que eligió, y después las mejor puntuadas. Nunca las que ya vio */
    override suspend fun recommendations(): List<Movie> = read {
        val tastes = account.tastes
        val seen = orders.filterNot { it.cancelled }.mapNotNull { it.quote.showtime?.movieId }.toSet()
        val inFormat = catalog.data.slots.filter { it.format == tastes.format }.map { it.movieId }.toSet()
        catalog.data.movies.filter { it.id !in seen }
            .sortedWith(compareByDescending<Movie> { it.genre in tastes.genres }.thenByDescending { it.id in inFormat }.thenByDescending { it.rating ?: 0.0 })
            .take(8)
    }

    private fun find(id: String): Show = catalog.show(id) ?: throw rejected("Función no encontrada", "SHOWTIME_NOT_FOUND", 404)

    private fun DemoState.seatsOf(show: Show): List<Seat> {
        val own = orders.filter { !it.cancelled && it.quote.showtime?.id == show.id }.flatMap { it.seatIds }.toSet()
        return catalog.seats(show).map { if (it.id in own) it.copy(sold = true) else it }
    }

    // ---------- Compra ----------

    private fun DemoState.current(): DemoHold? = hold?.takeIf { it.expiresAt > now() }

    private fun DemoHold.present() = Hold(id, HoldState.ACTIVE, expiresAt, now(), showtime, seats)

    override suspend fun currentHold(): Envelope<Hold> = read { Envelope(current()?.present()) }

    override suspend fun reserve(body: HoldRequest): Hold = change {
        if (body.seats.size > catalog.rates.maxTickets) throw rejected("Puedes elegir hasta ${catalog.rates.maxTickets} asientos por compra", "TOO_MANY_SEATS", 400)
        val show = find(body.showtimeId)
        if (show.startsAt <= now().atCinema()) throw rejected("Esta función ya empezó", "SHOWTIME_STARTED")
        val rating = catalog.movie(show.slot.movieId)?.ageRating
        if (rating in ADULTS_ONLY && body.seats.any { it.type == TicketType.CHILD }) {
            throw rejected("Esta película es $rating: no se venden entradas de niño", "CHILD_NOT_ALLOWED", 400)
        }
        val plan = seatsOf(show).associateBy { it.id }
        val chosen = body.seats.map { (plan[it.seatId] ?: throw rejected("Alguno de los asientos no existe en esta función", "INVALID_SEATS", 400)) to it.type }
        chosen.firstOrNull { it.first.taken }?.let { throw rejected("El asiento ${it.first.name} ya no está libre", "SEATS_TAKEN") }
        // Cambiar los asientos de la misma función no reinicia el tiempo
        val before = current()?.takeIf { it.showtime.id == show.id }
        val next = cinema.hold(show, chosen, now())
        copy(hold = if (before == null) next else next.copy(id = before.id, expiresAt = before.expiresAt))
    }.hold!!.present()

    override suspend fun release(holdId: String) { change { if (hold?.id == holdId) copy(hold = null) else this } }

    override suspend fun checkoutOptions(): CheckoutOptions = read { CheckoutOptions(catalog.data.cards) }

    override suspend fun quote(body: Purchase): Quote = read { quoteOf(body) }

    private fun DemoState.quoteOf(body: Purchase): Quote {
        val held = body.holdId?.let { id ->
            current()?.takeIf { it.id == id } ?: throw rejected("El tiempo para pagar terminó y tus asientos quedaron libres. Elígelos otra vez", "HOLD_EXPIRED")
        }
        val seats = held?.let { cinema.priced(find(it.showtime.id), it.seats) }.orEmpty()
        return cinema.pricing.quote(held?.showtime, seats, body.products, body.points, balance, body.pickup ?: today)
    }

    override suspend fun pay(body: PaymentRequest): Payment {
        delay(bankTime)
        return change {
            if (body.key in payments) return@change this
            val quote = quoteOf(Purchase(body.holdId, body.products, body.points, body.pickup))
            if (cents(quote.total) != cents(body.expectedTotal)) {
                throw rejected("El precio cambió: ahora el total es ${money(quote.total)}. Revísalo antes de pagar", "PRICE_CHANGED")
            }
            if (quote.total > 0 && body.method == PaymentMethod.POINTS) throw rejected("Tus puntos no cubren toda la compra: elige cómo pagar el resto", "POINTS_NOT_ENOUGH", 400)
            if (quote.needsBilling && body.billing == null) throw rejected("Las compras de más de $50 necesitan tus datos de facturación", "BILLING_REQUIRED", 400)
            val card = body.savedCard?.let { id ->
                account.cards.find { it.id == id }?.also { if (it.expired(today)) throw rejected("Esa tarjeta ya venció", "CARD_EXPIRED", 400) }
                    ?: throw rejected("Tarjeta no encontrada", "CARD_NOT_FOUND", 404)
            }
            val refusal = REFUSALS[body.card].takeIf { body.method == PaymentMethod.CARD && card == null }
            if (refusal != null) {
                // Los asientos siguen apartados: se puede pagar con otra tarjeta
                return@change copy(payments = payments + (body.key to refusal.copy(key = body.key, total = quote.total)))
            }
            val method = when {
                body.method == PaymentMethod.POINTS -> "Puntos"
                card != null -> "Tarjeta de prueba ${card.brand} ••${card.last4}"
                else -> "Tarjeta de prueba"
            }
            val (sold, order) = cinema.sell(this, quote, current().takeIf { body.holdId != null }, method, now(), body.pickup ?: today)
            sold.copy(
                hold = if (body.holdId != null) null else hold,
                payments = payments + (body.key to Payment(body.key, PaymentState.APPROVED, quote.total, orderId = order.id, pointsEarned = order.pointsEarned)),
            )
        }.payments.getValue(body.key)
    }

    override suspend fun payment(key: String): Payment = read { payments[key] ?: throw rejected("No hay ningún pago con esa clave", "PAYMENT_NOT_FOUND", 404) }

    // ---------- Compras hechas ----------

    override suspend fun orders(kind: String, page: Int, limit: Int): Page<OrderSummary> = read {
        orders.filter { if (kind == OrderKind.TICKETS.id) it.startsAt != null else it.hasSnacks }.sortedByDescending { it.createdAt }.paged(page, limit) { order ->
            val show = order.quote.showtime
            OrderSummary(
                order.id, order.quote.total, order.stateNow, order.createdAt, order.quote.tickets.size, order.quote.products.sumOf { it.quantity },
                show?.movieTitle, show?.poster, show?.date, show?.time, show?.room, order.productText.ifEmpty { null }, order.quote.products.mapNotNull { it.image },
                upcoming = show != null && !order.cancelled && !order.over(now()),
            )
        }
    }

    override suspend fun tickets(): List<Ticket> = read {
        orders.filter { it.startsAt != null && !it.cancelled && !it.over(now()) }.sortedBy { it.startsAt }.map { order ->
            val show = order.quote.showtime!!
            Ticket(
                order.id, order.code, show.movieTitle, show.poster, show.date, show.time, show.room, order.quote.tickets.map { it.seat }, order.startsAt!!,
                format = show.format, language = show.language, snacksToCollect = order.hasSnacks,
            )
        }
    }

    override suspend fun order(id: String): OrderDetail = read {
        val order = own(id)
        val quote = order.quote
        val show = quote.showtime
        OrderDetail(
            order.id, quote.total, quote.subtotal, quote.taxes, quote.serviceFee, order.method, order.stateNow, order.createdAt, quote.points.used, quote.points.discount,
            order.refund, "completado".takeIf { (order.refund ?: 0.0) > 0 }, order.code,
            tickets = quote.tickets.groupBy { Triple(it.vip, it.type, it.price) }.values.mapIndexed { i, group ->
                OrderTicketItem(i + 1, show!!.movieTitle, show.poster, show.room, show.date, show.time, group.size, dollars(group.sumOf { cents(it.price) }), group.map { it.seat }, group.first().type)
            },
            products = quote.products.mapIndexed { i, it -> OrderProductItem(i + 1, it.name, it.image, it.quantity, it.subtotal, it.size, it.extras.ifEmpty { null }, it.notes) },
            barOrder = BarPickup(order.barState(now()), order.day).takeIf { order.hasSnacks },
            savings = quote.savings,
        )
    }

    override suspend fun cancellation(id: String): Cancellation = read { cinema.terms(this, own(id), now()) }

    override suspend fun cancel(id: String, body: CancelRequest) {
        change {
            val order = own(id)
            val refund = cinema.terms(this, order, now()).refund
            if (cents(refund) != cents(body.expectedRefund)) throw rejected("El reembolso cambió: ahora es de ${money(refund)}. Revísalo antes de cancelar", "REFUND_CHANGED")
            cinema.cancel(this, order, now())
        }
    }

    override suspend fun barOrders(): List<BarOrder> = read {
        orders.filter { it.hasSnacks }.sortedByDescending { it.createdAt }.map { order ->
            val state = order.barState(now())
            val mark = if (order.startsAt == null) "PF-S1:" else "PF-T1:"
            BarOrder(order.id, state, order.day, order.productText, order.quote.products.mapNotNull { it.image }, (mark + order.code).takeIf { state == BarOrderState.PAID })
        }
    }

    private fun DemoState.own(id: String): DemoOrder = orders.find { it.id == id } ?: throw rejected("Orden no encontrada", "ORDER_NOT_FOUND", 404)
    private val DemoOrder.stateNow: OrderState get() = if (cancelled) OrderState.CANCELLED else OrderState.COMPLETED
    private val DemoOrder.productText: String get() = quote.products.joinToString(", ") { "${it.quantity} × ${it.name}" }

    // ---------- Cuenta ----------

    override suspend fun verify(): Verified = read { Verified(user) }
    override suspend fun account(): Account = read { account }

    override suspend fun updateUser(id: Int, body: UserUpdate): User = change {
        // El nombre también va en sus reseñas
        copy(user = user.copy(name = body.name ?: user.name), reviews = reviews.map { it.copy(author = body.name ?: it.author) })
    }.user

    override suspend fun updateAccount(body: AccountUpdate) {
        editAccount {
            copy(
                lastName = body.lastName.ifEmpty { null }, phone = body.phone.ifEmpty { null }, document = body.document.ifEmpty { null },
                documentType = when (body.documentType) { "cedula" -> DocumentType.CEDULA; "ruc" -> DocumentType.RUC; "pasaporte" -> DocumentType.PASSPORT; else -> null },
                birthDate = body.birthDate.ifEmpty { null }?.let(LocalDate::parse),
            )
        }
    }

    override suspend fun addCard(body: NewCard) {
        val card = SavedCard(0, body.brand, body.last4, body.month, body.year)
        if (card.expired(today)) throw rejected("Esa tarjeta ya venció", "VALIDATION_ERROR", 400)
        change { copy(account = account.copy(cards = account.cards + card.copy(id = lastId + 1)), lastId = lastId + 1) }
    }

    override suspend fun removeCard(id: Int) = editAccount { copy(cards = cards.filter { it.id != id }) }

    override suspend fun saveBilling(body: BillingUpdate) = editAccount {
        val (type, document, name) = body
        copy(billing = if (type == null || document == null || name == null) null else Billing(type, document, name, body.address))
    }

    override suspend fun savePreferences(body: PreferencesUpdate) = editAccount {
        copy(
            tastes = Tastes(body.genres ?: tastes.genres, if (body.format == null) tastes.format else body.format!!.ifEmpty { null }),
            permissions = Permissions(body.promotions ?: permissions.promotions, body.recommendations ?: permissions.recommendations),
        )
    }

    private suspend fun editAccount(edit: Account.() -> Account) { change { copy(account = account.edit()) } }

    // ---------- Puntos ----------

    override suspend fun points(): Points = read { Points(balance, dollars(balance)) }

    override suspend fun pointsHistory(page: Int, limit: Int): Page<PointsMove> = read { moves.sortedByDescending { it.date }.paged(page, limit) { it } }

    override suspend fun level(): Level = read {
        val since = today.minusMonths(12)
        val visits = orders.filter { it.attended(now()) && it.day > since }.distinctBy { it.day }.size
        val levels = catalog.data.levels
        val next = levels.find { visits < it.from }
        val gift = moves.lastOrNull { it.concept == GIFT }?.points.takeIf { giftYear == today.year }
        Level(levels.lastOrNull { visits >= it.from }?.id, visits, next?.let { NextLevel(it.id, it.from - visits) }, gift, levels)
    }

    override suspend fun rewards(): List<Reward> = read {
        catalog.data.rewards.map { reward -> Reward(reward.id, reward.name, reward.description, reward.points, reward.image, reward.stock, reward.validDays) }
    }

    override suspend fun redemptions(): List<Redemption> = read { redemptions }

    override suspend fun redeem(rewardId: Int): Redeemed {
        val done = change {
            cinema.redeem(this, catalog.data.rewards.find { it.id == rewardId } ?: throw rejected("Recompensa no encontrada", "CANNOT_REDEEM", 404), now())
        }.redemptions.first()
        return Redeemed(done.code, catalog.data.rewards.first { it.id == rewardId }.points, done.expiresAt)
    }

    // ---------- Favoritas y reseñas ----------

    override suspend fun favorites(): List<Favorite> = read { favorites.mapNotNull(catalog::movie).map { Favorite(it.id, it.title, it.poster, it.genre) } }
    override suspend fun addFavorite(body: FavoriteRequest) { change { copy(favorites = listOf(body.movieId) + (favorites - body.movieId)) } }
    override suspend fun removeFavorite(movieId: Int) { change { copy(favorites = favorites - movieId) } }

    /** Las de ejemplo y las propias, con la reacción de la persona ya contada */
    private fun DemoState.allReviews(): List<Review> {
        val samples = catalog.data.reviews.map {
            val movie = catalog.movie(it.movieId)!!
            Review(
                it.id, it.authorId, Review.MOVIE, it.movieId, it.title, it.text, it.rating, openedAt.minus(Duration.ofDays(it.daysAgo)),
                author = it.author, movie = movie.title, poster = movie.poster, likes = it.likes, dislikes = it.dislikes, replies = it.replies.size,
            )
        }
        return (reviews + samples).map { review ->
            val mine = reactions[review.id]
            review.copy(
                likes = review.likes + if (mine == Reaction.LIKE) 1 else 0, dislikes = review.dislikes + if (mine == Reaction.DISLIKE) 1 else 0,
                replies = review.replies + replies.count { it.reviewId == review.id }, reaction = mine,
            )
        }.sortedByDescending { it.createdAt }
    }

    private fun DemoState.attended(movieId: Int) = orders.any { it.quote.showtime?.movieId == movieId && it.attended(now()) }

    override suspend fun reviews(movieId: Int, page: Int, limit: Int): ReviewPage = read {
        val all = allReviews().filter { it.movieId == movieId }
        val count = { stars: Int -> all.count { it.rating == stars } }
        val average = if (all.isEmpty()) 0.0 else Math.round(all.sumOf { it.rating ?: 0 } * 10.0 / all.size) / 10.0
        val permission = when {
            reviews.any { it.movieId == movieId } -> ReviewPermission.DONE
            attended(movieId) -> ReviewPermission.ALLOWED
            else -> ReviewPermission.NOT_SEEN
        }
        val shown = all.paged(page, limit) { it }
        ReviewPage(ReviewList(shown.data, ReviewStats(all.size, average, StarCount(count(5), count(4), count(3), count(2), count(1))), permission), shown.pagination)
    }

    override suspend fun myReviews(page: Int, limit: Int): Page<Review> = read { allReviews().filter { it.authorId == user.id }.paged(page, limit) { it } }

    override suspend fun publishReview(body: NewReview) {
        change {
            if (reviews.any { it.movieId == body.movieId }) throw rejected("Ya has comentado esta película. Puedes editar tu comentario existente.", "ALREADY_REVIEWED", 400)
            if (!attended(body.movieId)) throw rejected("Solo puede reseñar quien compró entradas de esta película y ya fue a verla", "REVIEW_NOT_ALLOWED", 403)
            val movie = catalog.movie(body.movieId)!!
            val review = Review(lastId + 1, user.id, Review.MOVIE, movie.id, body.title, body.text, body.rating, now(), author = user.name, movie = movie.title, poster = movie.poster)
            copy(reviews = reviews + review, lastId = lastId + 1)
        }
    }

    override suspend fun updateReview(id: Int, body: ReviewUpdate) {
        change { copy(reviews = reviews.map { if (it.id == id) it.copy(title = body.title, text = body.text, rating = body.rating, updatedAt = now()) else it }) }
    }

    override suspend fun removeReview(id: Int) {
        change { copy(reviews = reviews.filter { it.id != id }, replies = replies.filter { it.reviewId != id }, reactions = reactions - id) }
    }

    override suspend fun react(reviewId: Int, body: ReactionRequest): ReactionResult {
        val after = change { copy(reactions = if (reactions[reviewId] == body.reaction) reactions - reviewId else reactions + (reviewId to body.reaction)) }
        val review = read { allReviews().first { it.id == reviewId } }
        return ReactionResult(if (reviewId in after.reactions) "added" else "removed", ReactionCount(review.likes, review.dislikes))
    }

    override suspend fun replies(reviewId: Int, page: Int, limit: Int): Page<Reply> = read {
        val sample = catalog.data.reviews.find { it.id == reviewId }
        val before = sample?.replies.orEmpty().map { Reply(it.id, it.authorId, it.text, openedAt.minus(Duration.ofDays(sample!!.daysAgo - 1)), it.author) }
        (before + replies.filter { it.reviewId == reviewId }.map { it.reply.copy(author = user.name) }).paged(page, limit) { it }
    }

    override suspend fun reply(reviewId: Int, body: ReplyRequest) {
        change { copy(replies = replies + OwnReply(reviewId, Reply(lastId + 1, user.id, body.text, now(), user.name)), lastId = lastId + 1) }
    }

    override suspend fun removeReply(id: Int) { change { copy(replies = replies.filter { it.reply.id != id }) } }

    private fun <A, B> List<A>.paged(page: Int, limit: Int, convert: (A) -> B): Page<B> =
        Page(drop((page - 1) * limit).take(limit).map(convert), Pagination(page, page * limit < size, (size + limit - 1) / limit))

    companion object {
        /** Cuántos días de cartelera se ven */
        private const val DAYS = 7L
        private const val GIFT = "Regalo de cumpleaños"
        private val ADULTS_ONLY = setOf("15+", "18+")

        /** Lo que respondería el banco a las tarjetas que no pagan */
        private val REFUSALS = mapOf(
            "rechazada" to Payment("", PaymentState.REJECTED, reason = "El banco rechazó la tarjeta. No se hizo ningún cobro."),
            "sin_respuesta" to Payment("", PaymentState.NO_RESPONSE, reason = "El banco no respondió. No se hizo ningún cobro: puedes intentarlo otra vez."),
        )
    }
}
