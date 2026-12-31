package com.parkyfilms.core.data.favorites

import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.Favorite
import com.parkyfilms.core.model.FavoriteRequest
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.update

/** Las películas favoritas de quien tiene la sesión abierta */
@Singleton
class FavoritesRepository @Inject constructor(private val api: ParkyApi, private val session: SessionStore) {
    private data class Known(val owner: Int? = null, val movies: Set<Int> = emptySet())
    private val known = MutableStateFlow(Known())

    /** Al salir o cambiar de cuenta dejan de verse */
    val movies: Flow<Set<Int>> = combine(known, session.state) { known, now -> if (now.user != null && now.user?.id == known.owner) known.movies else emptySet() }

    suspend fun refresh(): List<Favorite> {
        val owner = session.current().user?.id ?: return emptyList()
        return api.favorites().also { list -> known.value = Known(owner, list.map { it.movieId }.toSet()) }
    }

    suspend fun set(movieId: Int, wanted: Boolean) {
        val owner = session.current().user?.id ?: return
        try {
            if (wanted) api.addFavorite(FavoriteRequest(movieId)) else api.removeFavorite(movieId)
        } catch (e: ApiException) {
            // Ya estaba así, quizá por un toque anterior o desde la web
            if (e.status != if (wanted) 409 else 404) throw e
        }
        // La lista pudo no haber llegado, o ser de otra cuenta
        known.update { before ->
            val movies = before.movies.takeIf { before.owner == owner }.orEmpty()
            Known(owner, if (wanted) movies + movieId else movies - movieId)
        }
    }
}
