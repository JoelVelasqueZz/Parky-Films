package com.parkyfilms.app.reviews

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.common.FormViewModel
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.problems
import com.parkyfilms.app.common.toUiText
import com.parkyfilms.app.common.value
import com.parkyfilms.app.navigation.ReviewForm
import com.parkyfilms.core.data.catalog.CatalogRepository
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.network.ReviewPage
import com.parkyfilms.core.data.network.neverSent
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.NewReview
import com.parkyfilms.core.model.Reaction
import com.parkyfilms.core.model.ReactionRequest
import com.parkyfilms.core.model.Reply
import com.parkyfilms.core.model.ReplyRequest
import com.parkyfilms.core.model.Review
import com.parkyfilms.core.model.ReviewList
import com.parkyfilms.core.model.ReviewPermission
import com.parkyfilms.core.model.ReviewStats
import com.parkyfilms.core.model.ReviewUpdate
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.io.IOException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Las respuestas de una reseña y la que se está escribiendo */
data class ReviewThread(
    val replies: List<Reply> = emptyList(),
    val loaded: Boolean = false,
    val hasMore: Boolean = false,
    val text: String = "",
    val busy: Boolean = false,
)

data class ReviewsState(
    val loading: Boolean = true,
    val failure: Failure? = null,
    val reviews: List<Review> = emptyList(),
    val hasMore: Boolean = false,
    val movie: String? = null,
    val stats: ReviewStats = ReviewStats(),
    /** `null`: sin sesión, o todavía no se sabe */
    val permission: ReviewPermission? = null,
    /** Abiertas, por reseña */
    val threads: Map<Int, ReviewThread> = emptyMap(),
    /** La reseña que espera una respuesta del servidor */
    val busy: Int? = null,
    /** Qué salió mal, junto a la reseña de la que se habla */
    val problem: Pair<Int, UiText>? = null,
)

/** Las reseñas de una película, o las propias si no se dice cuál. Qué se ve y quién puede escribir lo decide el servidor */
@HiltViewModel(assistedFactory = ReviewsViewModel.Factory::class)
class ReviewsViewModel @AssistedInject constructor(
    @Assisted private val movieId: Int?,
    private val api: ParkyApi,
    private val catalog: CatalogRepository,
    session: SessionStore,
) : ViewModel() {
    @AssistedFactory
    interface Factory { fun create(movieId: Int?): ReviewsViewModel }

    private val mutable = MutableStateFlow(ReviewsState())
    val state = mutable.asStateFlow()
    val userId = session.state.map { it.user?.id }.stateIn(viewModelScope, SharingStarted.Eagerly, null)

    init {
        viewModelScope.launch {
            val title = catalog.catalog.first()?.movies?.find { it.id == movieId }?.title
            mutable.update { it.copy(movie = title) }
        }
    }

    private suspend fun page(number: Int, size: Int): ReviewPage =
        if (movieId != null) api.reviews(movieId, number, size)
        else api.myReviews(number, size).let { ReviewPage(ReviewList(it.data), it.pagination) }

    /** Vuelve a pedir lo que ya se veía: así desaparece lo que se ocultó o borró */
    fun refresh() { viewModelScope.launch { reload() } }

    private suspend fun reload() {
        mutable.update { it.copy(loading = true) }
        val pages = ((seen + PAGE - 1) / PAGE).coerceAtLeast(1)
        when (val result = load { page(1, pages * PAGE) }) {
            is Load.Ready -> {
                val (data, pagination) = result.value
                seen = data.reviews.size
                mutable.update { it.copy(loading = false, failure = null, reviews = data.reviews.shown(), hasMore = pagination.more, stats = data.stats, permission = data.permission) }
                skipHidden()
            }
            is Load.Failed -> mutable.update { it.copy(loading = false, failure = result.failure) }
            Load.Loading -> Unit
        }
    }

    /** Cuántas llegaron, también las que no son de películas: con eso se cuentan las páginas */
    private var seen = 0

    private fun List<Review>.shown() = filter { it.kind == Review.MOVIE }

    fun more() {
        if (mutable.value.loading || !mutable.value.hasMore) return
        mutable.update { it.copy(loading = true) }
        viewModelScope.launch {
            when (val result = load { page(seen / PAGE + 1, PAGE) }) {
                is Load.Ready -> {
                    val (data, pagination) = result.value
                    seen += data.reviews.size
                    // Una reseña nueva corre las páginas: sin esto, otra saldría dos veces
                    mutable.update { it.copy(loading = false, failure = null, reviews = (it.reviews + data.reviews.shown()).distinctBy(Review::id), hasMore = pagination.more) }
                    skipHidden()
                }
                is Load.Failed -> mutable.update { it.copy(loading = false, failure = result.failure) }
                Load.Loading -> Unit
            }
        }
    }

    /** Entre las propias llegan sugerencias al cine, que no se muestran: una página de ellas no significa que no haya reseñas */
    private fun skipHidden() { if (mutable.value.reviews.isEmpty()) more() }

    /** Una acción a la vez. Si falla, se vuelve a mirar cómo quedó en el servidor */
    private fun act(review: Review, action: suspend () -> UiText?) {
        if (mutable.value.busy != null) return
        mutable.update { it.copy(busy = review.id, problem = null) }
        viewModelScope.launch {
            val problem = when (val result = load { action() }) {
                is Load.Failed -> result.failure.toUiText().also { reload() }
                else -> result.value
            }
            mutable.update { it.copy(busy = null, problem = problem?.let { text -> review.id to text }) }
        }
    }

    private fun change(id: Int, edit: (Review) -> Review) = mutable.update { it.copy(reviews = it.reviews.map { r -> if (r.id == id) edit(r) else r }) }
    private fun thread(id: Int, edit: (ReviewThread) -> ReviewThread) = mutable.update { it.threads[id]?.let { open -> it.copy(threads = it.threads + (id to edit(open))) } ?: it }

    fun react(review: Review, reaction: Reaction) = act(review) {
        val result = api.react(review.id, ReactionRequest(reaction))
        change(review.id) { it.copy(likes = result.stats.likes, dislikes = result.stats.dislikes, reaction = reaction.takeIf { result.action != "removed" }) }
        null
    }

    fun remove(review: Review) = act(review) {
        api.removeReview(review.id)
        reload()
        null
    }

    fun toggle(review: Review) {
        if (review.id in mutable.value.threads) {
            mutable.update { it.copy(threads = it.threads - review.id) }
            return
        }
        mutable.update { it.copy(threads = it.threads + (review.id to ReviewThread())) }
        viewModelScope.launch {
            (load { readThread(review.id) } as? Load.Failed)?.let { failed ->
                mutable.update { it.copy(threads = it.threads - review.id, problem = review.id to failed.failure.toUiText()) }
            }
        }
    }

    private suspend fun readThread(id: Int): List<Reply> {
        val page = api.replies(id, 1, REPLIES)
        thread(id) { it.copy(replies = page.data, loaded = true, hasMore = page.pagination.more) }
        return page.data
    }

    fun moreReplies(review: Review) = act(review) {
        val next = (mutable.value.threads[review.id]?.replies?.size ?: 0) / REPLIES + 1
        val page = api.replies(review.id, next, REPLIES)
        thread(review.id) { it.copy(replies = (it.replies + page.data).distinctBy(Reply::id), hasMore = page.pagination.more) }
        null
    }

    fun write(review: Review, text: String) = thread(review.id) { if (text.length <= REPLY_MAX && !it.busy) it.copy(text = text) else it }

    fun reply(review: Review) {
        val open = mutable.value.threads[review.id] ?: return
        val text = open.text.trim()
        if (open.busy || !open.loaded || mutable.value.busy != null) return
        if (text.length < REPLY_MIN) {
            mutable.update { it.copy(problem = review.id to UiText.Res(R.string.check_reply)) }
            return
        }
        thread(review.id) { it.copy(busy = true) }
        act(review) {
            try {
                send(review.id, text)
            } finally {
                thread(review.id) { it.copy(busy = false) }
            }
        }
    }

    private suspend fun send(id: Int, text: String): UiText? {
        fun List<Reply>.mine() = filter { it.authorId == userId.value && it.text == text }.map { it.id }.toSet()
        val before = readThread(id).mine()
        try {
            api.reply(id, ReplyRequest(text))
        } catch (e: IOException) {
            if (e is ApiException || e.neverSent) throw e
            // Se perdió la respuesta: si ya está publicada no se ofrece mandarla otra vez
            val now = load { readThread(id) }.value ?: return UiText.Res(R.string.unsure_saved)
            if ((now.mine() - before).isEmpty()) return UiText.Res(R.string.unsure_saved)
        }
        thread(id) { it.copy(text = "") }
        val now = load { readThread(id) }.value
        change(id) { it.copy(replies = if (now != null && now.size < REPLIES) now.size else it.replies + 1) }
        return null
    }

    fun removeReply(review: Review, reply: Reply) = act(review) {
        api.removeReply(reply.id)
        thread(review.id) { it.copy(replies = it.replies - reply) }
        change(review.id) { it.copy(replies = (it.replies - 1).coerceAtLeast(0)) }
        null
    }

    companion object {
        const val PAGE = 10
        const val REPLIES = 50
        /** Los límites del servidor, para no enviar lo que rechazaría */
        const val REPLY_MIN = 5
        const val REPLY_MAX = 1000
    }
}

/** Escribir una reseña o cambiar la propia */
@HiltViewModel(assistedFactory = ReviewFormViewModel.Factory::class)
class ReviewFormViewModel @AssistedInject constructor(@Assisted private val form: ReviewForm, private val api: ParkyApi) :
    FormViewModel(mapOf(RATING to if (form.rating > 0) "${form.rating}" else "", TITLE to form.title, TEXT to form.text)) {
    @AssistedFactory
    interface Factory { fun create(form: ReviewForm): ReviewFormViewModel }

    fun send() = submit({
        problems(
            RATING to UiText.Res(R.string.check_stars).takeIf { _ -> it[RATING].isEmpty() },
            TITLE to UiText.Res(R.string.check_review_title).takeIf { _ -> it[TITLE].trim().length < 3 },
            TEXT to UiText.Res(R.string.check_review_text).takeIf { _ -> it[TEXT].trim().length < 10 },
        )
    }) {
        val (title, text, rating) = Triple(it[TITLE].trim(), it[TEXT].trim(), it[RATING].toInt())
        try {
            if (form.reviewId != null) api.updateReview(form.reviewId, ReviewUpdate(title, text, rating))
            else api.publishReview(NewReview(Review.MOVIE, form.movieId, title, text, rating))
        } catch (e: IOException) {
            // Si se perdió la respuesta, el servidor dice si la reseña quedó hecha
            if (e is ApiException || e.neverSent || form.reviewId != null) throw e
            if (load { api.reviews(form.movieId, 1, 1) }.value?.data?.permission != ReviewPermission.DONE) throw e
        }
        true
    }

    companion object {
        const val RATING = "puntuacion"
        const val TITLE = "titulo"
        const val TEXT = "contenido"
    }
}
