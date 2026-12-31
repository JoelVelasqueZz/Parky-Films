@file:UseSerializers(InstantSerializer::class)

package com.parkyfilms.core.model

import java.time.Instant
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.UseSerializers

/** Si quien mira puede escribir su reseña. Lo decide el servidor */
@Serializable
enum class ReviewPermission {
    @SerialName("puede") ALLOWED,
    @SerialName("hecha") DONE,
    @SerialName("sin_ver") NOT_SEEN,
}

@Serializable
enum class Reaction {
    @SerialName("like") LIKE,
    @SerialName("dislike") DISLIKE,
}

@Serializable
data class Review(
    val id: Int,
    @SerialName("usuarioId") val authorId: Int,
    @SerialName("tipo") val kind: String = MOVIE,
    @SerialName("peliculaId") val movieId: Int? = null,
    @SerialName("titulo") val title: String,
    @SerialName("contenido") val text: String,
    @SerialName("puntuacion") val rating: Int? = null,
    @SerialName("fechaCreacion") val createdAt: Instant,
    @SerialName("fechaActualizacion") val updatedAt: Instant = createdAt,
    @SerialName("usuarioNombre") val author: String? = null,
    @SerialName("peliculaTitulo") val movie: String? = null,
    @SerialName("peliculaPoster") val poster: String? = null,
    @SerialName("totalLikes") val likes: Int = 0,
    @SerialName("totalDislikes") val dislikes: Int = 0,
    @SerialName("totalReplies") val replies: Int = 0,
    @SerialName("userReaction") val reaction: Reaction? = null,
) {
    val edited: Boolean get() = updatedAt != createdAt

    companion object {
        /** Las sugerencias para el cine llegan en la misma lista con otro tipo */
        const val MOVIE = "pelicula"
    }
}

@Serializable
data class StarCount(
    @SerialName("estrellas5") val five: Int = 0,
    @SerialName("estrellas4") val four: Int = 0,
    @SerialName("estrellas3") val three: Int = 0,
    @SerialName("estrellas2") val two: Int = 0,
    @SerialName("estrellas1") val one: Int = 0,
) {
    /** De cinco estrellas a una */
    val all: List<Int> get() = listOf(five, four, three, two, one)
}

@Serializable
data class ReviewStats(
    @SerialName("totalComentarios") val count: Int = 0,
    @SerialName("puntuacionPromedio") val average: Double = 0.0,
    @SerialName("distribucionPuntuaciones") val stars: StarCount = StarCount(),
)

@Serializable
data class ReviewList(
    @SerialName("comentarios") val reviews: List<Review> = emptyList(),
    @SerialName("estadisticas") val stats: ReviewStats = ReviewStats(),
    /** `null` sin sesión */
    @SerialName("permisoResena") val permission: ReviewPermission? = null,
)

@Serializable
data class NewReview(
    @SerialName("tipo") val kind: String,
    @SerialName("peliculaId") val movieId: Int,
    @SerialName("titulo") val title: String,
    @SerialName("contenido") val text: String,
    @SerialName("puntuacion") val rating: Int,
)

@Serializable
data class ReviewUpdate(
    @SerialName("titulo") val title: String,
    @SerialName("contenido") val text: String,
    @SerialName("puntuacion") val rating: Int,
)

@Serializable
data class Reply(
    val id: Int,
    @SerialName("usuarioId") val authorId: Int,
    @SerialName("contenido") val text: String,
    @SerialName("fechaCreacion") val createdAt: Instant,
    @SerialName("usuarioNombre") val author: String? = null,
)

@Serializable
data class ReplyRequest(@SerialName("contenido") val text: String)

@Serializable
data class ReactionRequest(@SerialName("tipo") val reaction: Reaction)

@Serializable
data class ReactionCount(@SerialName("totalLikes") val likes: Int = 0, @SerialName("totalDislikes") val dislikes: Int = 0)

/** [action]: `removed` si repetirla la quitó */
@Serializable
data class ReactionResult(val action: String, val stats: ReactionCount)

@Serializable
data class Favorite(
    @SerialName("peliculaId") val movieId: Int,
    @SerialName("titulo") val title: String,
    val poster: String? = null,
    @SerialName("genero") val genre: String? = null,
    @SerialName("anio") val year: Int? = null,
)

@Serializable
data class FavoriteRequest(@SerialName("peliculaId") val movieId: Int)
