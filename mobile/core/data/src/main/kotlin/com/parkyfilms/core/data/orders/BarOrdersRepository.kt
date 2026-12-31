package com.parkyfilms.core.data.orders

import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.storage.AccountCache
import com.parkyfilms.core.data.storage.DocumentDao
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.model.BarOrder
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow

/** Los pedidos del bar de la persona: el QR para retirarlos se enseña también sin conexión */
@Singleton
class BarOrdersRepository @Inject constructor(api: ParkyApi, documents: DocumentDao, session: SessionStore, scope: CoroutineScope) {
    private val saved = AccountCache("bar-orders", BarOrder.serializer(), documents, session, scope) { api.barOrders() }

    val orders: Flow<List<BarOrder>> = saved.items

    suspend fun refresh() = saved.refresh()
}
