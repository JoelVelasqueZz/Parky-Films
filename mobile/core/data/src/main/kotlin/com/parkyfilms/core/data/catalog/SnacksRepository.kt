package com.parkyfilms.core.data.catalog

import com.parkyfilms.core.data.booking.CartStore
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.storage.DocumentDao
import com.parkyfilms.core.data.storage.read
import com.parkyfilms.core.data.storage.write
import com.parkyfilms.core.model.Product
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow

/** La carta del bar. Se guarda en el teléfono cada vez que se carga bien */
@Singleton
class SnacksRepository @Inject constructor(private val api: ParkyApi, private val documents: DocumentDao, private val cart: CartStore) {
    private val memory = MutableStateFlow<List<Product>?>(null)

    /** La última que se conoce, o `null` si nunca se cargó */
    val products: Flow<List<Product>?> = flow {
        if (memory.value == null) memory.compareAndSet(null, documents.read(NAME))
        emitAll(memory)
    }

    suspend fun refresh() {
        val fresh = api.products()
        memory.value = fresh
        documents.write(NAME, fresh)
        cart.keepOnly(fresh.map { it.id }.toSet())
    }

    private companion object {
        const val NAME = "snacks"
    }
}
