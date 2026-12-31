package com.parkyfilms.core.data.orders

import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.storage.AccountCache
import com.parkyfilms.core.data.storage.DocumentDao
import com.parkyfilms.core.model.Ticket
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow

/** Las entradas por usar, a mano también sin conexión */
@Singleton
class TicketsRepository @Inject constructor(api: ParkyApi, documents: DocumentDao, session: SessionStore, scope: CoroutineScope) {
    private val saved = AccountCache("tickets", Ticket.serializer(), documents, session, scope) { api.tickets() }

    val tickets: Flow<List<Ticket>> = saved.items

    suspend fun refresh() = saved.refresh()
}
