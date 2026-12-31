package com.parkyfilms.app

import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.movies.FavoritesViewModel
import com.parkyfilms.app.navigation.ReviewForm
import com.parkyfilms.app.reviews.ReviewFormViewModel
import com.parkyfilms.app.reviews.ReviewsViewModel
import com.parkyfilms.core.data.catalog.CatalogRepository
import com.parkyfilms.core.data.favorites.FavoritesRepository
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.Page
import com.parkyfilms.core.data.network.Pagination
import com.parkyfilms.core.data.network.ReviewPage
import com.parkyfilms.core.model.Favorite
import com.parkyfilms.core.model.FavoriteRequest
import com.parkyfilms.core.model.NewReview
import com.parkyfilms.core.model.Reaction
import com.parkyfilms.core.model.ReactionCount
import com.parkyfilms.core.model.ReactionRequest
import com.parkyfilms.core.model.ReactionResult
import com.parkyfilms.core.model.Reply
import com.parkyfilms.core.model.ReplyRequest
import com.parkyfilms.core.model.Review
import com.parkyfilms.core.model.ReviewList
import com.parkyfilms.core.model.ReviewPermission
import com.parkyfilms.core.model.ReviewStats
import com.parkyfilms.core.model.ReviewUpdate
import java.net.SocketTimeoutException
import java.time.Instant
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** Un servidor de mentira con las mismas reglas: una reseña por película, y repetir una reacción la quita */
private class ReviewsApi : FakeApi() {
    val reviews = mutableListOf(review(1, author = 1), review(2, author = 1))
    val replies = mutableListOf<Reply>()
    var permission = ReviewPermission.ALLOWED
    val saved = mutableListOf<Int>()
    /** Hace lo pedido, pero la respuesta no llega */
    var cut = false
    var gate: CompletableDeferred<Unit>? = null
    var sent = 0

    private suspend fun <T> done(value: T): T { sent++; gate?.await(); if (cut) throw SocketTimeoutException(); return value }

    override suspend fun reviews(movieId: Int, page: Int, limit: Int): ReviewPage {
        val shown = reviews.drop((page - 1) * limit).take(limit)
        return answer(ReviewPage(ReviewList(shown, ReviewStats(reviews.size, 4.0), permission), Pagination(page, totalPages = (reviews.size + limit - 1) / limit)))
    }
    override suspend fun myReviews(page: Int, limit: Int) = reviews.filter { it.authorId == ANA.id }.let { answer(Page(it.drop((page - 1) * limit).take(limit), Pagination(page, totalPages = (it.size + limit - 1) / limit))) }
    override suspend fun publishReview(body: NewReview) {
        if (permission != ReviewPermission.ALLOWED) throw ApiException(400, "ALREADY_REVIEWED", "Ya has comentado esta película.")
        reviews.add(0, review(reviews.size + 1, ANA.id, body.title)); permission = ReviewPermission.DONE
        done(Unit)
    }
    override suspend fun updateReview(id: Int, body: ReviewUpdate) { reviews.replaceAll { if (it.id == id) it.copy(title = body.title, text = body.text, rating = body.rating) else it }; done(Unit) }
    override suspend fun removeReview(id: Int) { reviews.removeAll { it.id == id }; done(Unit) }
    override suspend fun react(reviewId: Int, body: ReactionRequest): ReactionResult {
        val before = reviews.find { it.id == reviewId } ?: throw ApiException(404, "COMMENT_NOT_FOUND", "Comentario no encontrado")
        val now = body.reaction.takeIf { it != before.reaction }
        val after = before.copy(reaction = now, likes = if (now == Reaction.LIKE) 1 else 0, dislikes = if (now == Reaction.DISLIKE) 1 else 0)
        reviews.replaceAll { if (it.id == reviewId) after else it }
        return done(ReactionResult(if (now == null) "removed" else "updated", ReactionCount(after.likes, after.dislikes)))
    }
    override suspend fun replies(reviewId: Int, page: Int, limit: Int) = answer(Page(replies.toList()))
    override suspend fun reply(reviewId: Int, body: ReplyRequest) { replies += Reply(replies.size + 1, ANA.id, body.text, Instant.EPOCH); done(Unit) }
    override suspend fun removeReply(id: Int) { replies.removeAll { it.id == id }; done(Unit) }

    override suspend fun favorites() = answer(saved.map { Favorite(it, "Película $it") })
    override suspend fun addFavorite(body: FavoriteRequest) { if (body.movieId in saved) throw ApiException(409, "CONFLICT", "Ya está"); saved += body.movieId; done(Unit) }
    override suspend fun removeFavorite(movieId: Int) { if (!saved.remove(movieId)) throw ApiException(404, "NOT_FOUND", "No está"); done(Unit) }
}

private fun review(id: Int, author: Int, title: String = "Reseña $id") = Review(id, author, movieId = 1, title = title, text = "Un texto largo", rating = 4, createdAt = Instant.EPOCH)

class ReviewsTest {
    @get:Rule val main = MainDispatcherRule()
    private val api = ReviewsApi()
    private val session = testSession()
    private fun reviews(movie: Int? = 1) = ReviewsViewModel(movie, api, CatalogRepository(api, FakeDocuments()), session).apply { refresh() }
    private suspend fun signIn() = session.signIn(ANA, "token")

    @Test fun `una reseña que el administrador ocultó desaparece al volver`() = runTest {
        val model = reviews()
        assertEquals(listOf(1, 2), model.state.value.reviews.map { it.id })
        api.reviews.removeAll { it.id == 1 }
        model.refresh()
        assertEquals(listOf(2), model.state.value.reviews.map { it.id })
        api.offline = true
        model.refresh()
        assertEquals(1, model.state.value.reviews.size)
        assertEquals(Failure.Offline, model.state.value.failure)
    }

    @Test fun `más páginas se añaden sin repetir, y al volver siguen ahí`() = runTest {
        repeat(23) { api.reviews += review(it + 10, 1) }
        val model = reviews()
        assertEquals(10 to true, model.state.value.let { it.reviews.size to it.hasMore })
        model.more(); model.more()
        assertEquals(25 to false, model.state.value.let { it.reviews.size to it.hasMore })
        model.refresh()
        assertEquals(25 to false, model.state.value.let { it.reviews.size to it.hasMore })
    }

    @Test fun `un doble toque reacciona una vez, y repetir la quita`() = runTest {
        signIn()
        val model = reviews()
        val first = { model.state.value.reviews.first() }
        api.gate = CompletableDeferred()
        model.react(first(), Reaction.LIKE); model.react(first(), Reaction.LIKE)
        api.gate!!.complete(Unit)
        assertEquals(1, api.sent)
        assertEquals(Reaction.LIKE to 1, first().reaction to first().likes)
        model.react(first(), Reaction.LIKE)
        assertEquals(null to 0, first().reaction to first().likes)
    }

    @Test fun `si se pierde la respuesta de una reacción, se mira cómo quedó`() = runTest {
        signIn()
        val model = reviews()
        api.cut = true
        model.react(model.state.value.reviews.first(), Reaction.LIKE)
        assertEquals(Reaction.LIKE, model.state.value.reviews.first().reaction)
        assertEquals(1, model.state.value.problem?.first)
    }

    @Test fun `responder muestra la respuesta y suma una`() = runTest {
        signIn()
        val model = reviews()
        val first = model.state.value.reviews.first()
        model.toggle(first)
        model.write(first, "No"); model.reply(first)
        assertEquals(0, api.sent)
        assertNotNull(model.state.value.problem)
        model.write(first, "Muy de acuerdo"); model.reply(first)
        assertEquals("", model.state.value.threads.getValue(1).text)
        assertEquals(listOf("Muy de acuerdo"), model.state.value.threads.getValue(1).replies.map { it.text })
        assertEquals(1, model.state.value.reviews.first().replies)
        model.removeReply(first, model.state.value.threads.getValue(1).replies.single())
        assertEquals(0, model.state.value.reviews.first().replies)
        assertTrue(api.replies.isEmpty())
    }

    @Test fun `si se pierde la respuesta al responder, no se ofrece mandarla otra vez`() = runTest {
        signIn()
        val model = reviews()
        val first = model.state.value.reviews.first()
        model.toggle(first)
        model.write(first, "Muy de acuerdo")
        api.cut = true
        model.reply(first)
        assertEquals("", model.state.value.threads.getValue(1).text)
        assertNull(model.state.value.problem)
        assertEquals(1, api.replies.size)
    }

    private fun form(route: ReviewForm = ReviewForm(1)) = ReviewFormViewModel(route, api)

    @Test fun `una reseña pide estrellas, título y texto antes de enviarse`() = runTest {
        val model = form()
        model.set("titulo", "Va"); model.send()
        assertEquals(setOf("puntuacion", "titulo", "contenido"), model.state.value.errors.keys)
        assertEquals(0, api.sent)
        model.set("puntuacion", "5"); model.set("titulo", " Gran final "); model.set("contenido", "Me gustó de principio a fin"); model.send()
        assertTrue(model.state.value.done)
        assertEquals("Gran final", api.reviews.first().title)
    }

    @Test fun `si se pierde la respuesta al publicar, se comprueba si quedó hecha`() = runTest {
        api.cut = true
        val model = form().apply { set("puntuacion", "5"); set("titulo", "Gran final"); set("contenido", "Me gustó de principio a fin"); send() }
        assertTrue(model.state.value.done)
        val again = form().apply { set("puntuacion", "5"); set("titulo", "Gran final"); set("contenido", "Me gustó de principio a fin"); send() }
        assertFalse(again.state.value.done)
        assertEquals(UiText.Plain("Ya has comentado esta película."), again.state.value.failure)
    }

    @Test fun `mis reseñas son solo las propias y se pueden cambiar y eliminar`() = runTest {
        signIn()
        api.reviews += review(5, ANA.id)
        val model = reviews(null)
        val mine = model.state.value.reviews.single()
        form(ReviewForm(1, mine.id, 4, mine.title, mine.text)).apply { set("titulo", "Otro título"); send() }
        model.refresh()
        assertEquals("Otro título", model.state.value.reviews.single().title)
        model.remove(mine)
        assertTrue(model.state.value.reviews.isEmpty())
    }

    private fun favorites() = FavoritesViewModel(FavoritesRepository(api, session), session)

    @Test fun `las sugerencias al cine no cuentan como reseñas ni esconden las que siguen`() = runTest {
        signIn()
        repeat(12) { api.reviews += review(it + 20, ANA.id).copy(kind = "sugerencia", movieId = null) }
        api.reviews += review(50, ANA.id)
        val model = reviews(null)
        assertEquals(listOf(50), model.state.value.reviews.map { it.id })
    }

    @Test fun `responder mientras se hace otra cosa no deja el botón trabado`() = runTest {
        signIn()
        val model = reviews()
        val first = model.state.value.reviews.first()
        model.toggle(first); model.write(first, "Muy de acuerdo")
        api.gate = CompletableDeferred()
        model.react(first, Reaction.LIKE); model.reply(first)
        api.gate!!.complete(Unit)
        assertFalse(model.state.value.threads.getValue(1).busy)
        model.reply(first)
        assertEquals(listOf("Muy de acuerdo"), api.replies.map { it.text })
    }

    @Test fun `una favorita se marca aunque la lista no haya podido cargar`() = runTest {
        signIn()
        api.offline = true
        val model = favorites().apply { refresh() }
        api.offline = false
        model.toggle(3)
        assertEquals(setOf(3), model.state.value.movies)
        assertEquals(listOf(3), api.saved)
    }

    @Test fun `guardar y quitar favoritas, y una que ya estaba no es un error`() = runTest {
        signIn()
        val model = favorites().apply { refresh() }
        api.saved += 3 // desde la web
        model.toggle(3)
        assertEquals(setOf(3), model.state.value.movies)
        assertNull(model.state.value.failure)
        model.toggle(3)
        assertEquals(emptySet<Int>(), model.state.value.movies)
        assertTrue(api.saved.isEmpty())
    }

    @Test fun `quitarla de la lista permite volver a guardarla, y al salir de la cuenta no queda nada`() = runTest {
        signIn()
        api.saved += 3
        val model = favorites().apply { refresh() }
        model.toggle(3)
        assertEquals(listOf(3), (model.state.value.list as Load.Ready).value.map { it.movieId })
        model.toggle(3)
        assertEquals(setOf(3), model.state.value.movies)
        session.signOut()
        assertEquals(emptySet<Int>(), model.state.value.movies)
    }
}
