package com.parkyfilms.core.data.orders

import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.data.storage.DocumentDao
import com.parkyfilms.core.data.storage.read
import com.parkyfilms.core.data.storage.write
import com.parkyfilms.core.model.Ticket
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable

/** Las entradas por usar. Quedan en el teléfono para abrirse sin conexión, y se borran al cerrar la sesión */
@Singleton
class TicketsRepository @Inject constructor(
    private val api: ParkyApi,
    private val documents: DocumentDao,
    private val session: SessionStore,
    scope: CoroutineScope,
) {
    @Serializable
    private data class Saved(val owner: Int?, val tickets: List<Ticket>)

    private val memory = MutableStateFlow<Saved?>(null)
    private val lock = Mutex()

    val tickets: Flow<List<Ticket>> = memory.filterNotNull().map { it.tickets }.distinctUntilChanged()

    init {
        scope.launch {
            session.state.filter { it != SessionState.Loading }.map { it.user?.id }.distinctUntilChanged().collect { owner ->
                lock.withLock {
                    if (memory.value?.owner != owner || owner == null) {
                        if (owner == null) documents.delete(NAME)
                        memory.value = documents.read<Saved>(NAME)?.takeIf { it.owner == owner } ?: Saved(owner, emptyList())
                    }
                }
            }
        }
    }

    suspend fun refresh() {
        val owner = session.current().user?.id ?: return
        val fresh = Saved(owner, api.tickets())
        lock.withLock {
            // La sesión pudo cerrarse mientras llegaba la respuesta
            if (session.current().user?.id != owner) return
            memory.value = fresh
            documents.write(NAME, fresh)
        }
    }

    private companion object {
        const val NAME = "tickets"
    }
}
