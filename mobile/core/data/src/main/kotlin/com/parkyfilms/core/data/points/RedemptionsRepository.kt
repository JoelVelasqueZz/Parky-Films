package com.parkyfilms.core.data.points

import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.data.storage.AccountCache
import com.parkyfilms.core.data.storage.DocumentDao
import com.parkyfilms.core.data.storage.read
import com.parkyfilms.core.data.storage.write
import com.parkyfilms.core.model.Redemption
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.Serializable

@Serializable
data class PendingRedemption(val owner: Int, val rewardId: Int, val before: Int)

/** Los canjes de la persona: el código se enseña en el cine, aunque no haya conexión */
@Singleton
class RedemptionsRepository @Inject constructor(api: ParkyApi, private val documents: DocumentDao, private val session: SessionStore, scope: CoroutineScope) {
    private val saved = AccountCache("redemptions", Redemption.serializer(), documents, session, scope) { api.redemptions() }

    val items: Flow<List<Redemption>> = saved.items

    suspend fun refresh() = saved.refresh()

    /** Uno recién hecho, por si la lista no llega */
    suspend fun add(redemption: Redemption) = saved.update { list -> listOf(redemption) + list.filterNot { it.code == redemption.code } }

    /** El canje que se envió y del que aún no se sabe el resultado. Sobrevive a cerrar la app */
    suspend fun pending(): PendingRedemption? {
        val owner = session.current().user?.id ?: return null
        return documents.read<PendingRedemption>(PENDING)?.takeIf { it.owner == owner }
    }

    /** Se anota antes de enviar. @param before cuántas veces se había canjeado ya */
    suspend fun expect(rewardId: Int, before: Int) {
        session.current().user?.id?.let { documents.write(PENDING, PendingRedemption(it, rewardId, before)) }
    }

    suspend fun settled() = documents.delete(PENDING)

    private companion object {
        const val PENDING = "pending-redemption"
    }
}
