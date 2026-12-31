package com.parkyfilms.core.data.storage

import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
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
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonNames

/**
 * Una lista de la cuenta que queda en el teléfono para verse sin conexión, y se borra al cerrar la sesión.
 *
 * @param name con qué nombre se guarda
 */
class AccountCache<T>(
    private val name: String,
    item: KSerializer<T>,
    private val documents: DocumentDao,
    private val session: SessionStore,
    scope: CoroutineScope,
    private val fetch: suspend () -> List<T>,
) {
    /** La primera versión de la app guardaba las entradas como `tickets` */
    @OptIn(ExperimentalSerializationApi::class)
    @Serializable
    private data class Saved<T>(val owner: Int?, @JsonNames("tickets") val items: List<T>)

    private val format = Saved.serializer(item)
    private val memory = MutableStateFlow<Saved<T>?>(null)
    private val lock = Mutex()

    val items: Flow<List<T>> = memory.filterNotNull().map { it.items }.distinctUntilChanged()

    init {
        scope.launch {
            session.state.filter { it != SessionState.Loading }.map { it.user?.id }.distinctUntilChanged().collect { owner ->
                lock.withLock {
                    if (memory.value?.owner != owner || owner == null) {
                        if (owner == null) documents.delete(name)
                        memory.value = documents.read(name, format)?.takeIf { it.owner == owner } ?: Saved(owner, emptyList())
                    }
                }
            }
        }
    }

    suspend fun refresh() {
        val owner = session.current().user?.id ?: return
        val fresh = fetch()
        save(owner) { fresh }
    }

    /** Cambia lo guardado sin preguntar al servidor */
    suspend fun update(change: (List<T>) -> List<T>) {
        session.current().user?.id?.let { save(it, change) }
    }

    private suspend fun save(owner: Int, change: (List<T>) -> List<T>): Unit = lock.withLock {
        // La sesión pudo cerrarse mientras llegaba la respuesta
        if (session.current().user?.id != owner) return
        val saved = Saved(owner, change(memory.value?.takeIf { it.owner == owner }?.items.orEmpty()))
        memory.value = saved
        documents.write(name, format, saved)
    }
}
