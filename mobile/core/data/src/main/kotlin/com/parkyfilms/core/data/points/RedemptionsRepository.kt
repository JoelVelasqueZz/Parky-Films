package com.parkyfilms.core.data.points

import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.storage.AccountCache
import com.parkyfilms.core.data.storage.DocumentDao
import com.parkyfilms.core.model.Redemption
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow

/** Los canjes de la persona: el código se enseña en el cine, aunque no haya conexión */
@Singleton
class RedemptionsRepository @Inject constructor(api: ParkyApi, documents: DocumentDao, session: SessionStore, scope: CoroutineScope) {
    private val saved = AccountCache("redemptions", Redemption.serializer(), documents, session, scope) { api.redemptions() }

    val items: Flow<List<Redemption>> = saved.items

    suspend fun refresh() = saved.refresh()

    /** Uno recién hecho, por si la lista no llega */
    suspend fun add(redemption: Redemption) = saved.update { list -> listOf(redemption) + list.filterNot { it.code == redemption.code } }
}
