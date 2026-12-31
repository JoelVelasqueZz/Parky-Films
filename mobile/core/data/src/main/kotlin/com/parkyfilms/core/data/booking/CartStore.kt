package com.parkyfilms.core.data.booking

import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.storage.DocumentDao
import com.parkyfilms.core.data.storage.read
import com.parkyfilms.core.data.storage.write
import com.parkyfilms.core.model.CartLine
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** Los snacks elegidos. Se guardan en el teléfono y no llevan precio: lo pone el servidor */
@Singleton
class CartStore @Inject constructor(private val documents: DocumentDao, session: SessionStore, scope: CoroutineScope) {
    private val mutable = MutableStateFlow<List<CartLine>>(emptyList())
    val lines: StateFlow<List<CartLine>> = mutable.asStateFlow()
    private val lock = Mutex()
    private var restored = false

    init {
        scope.launch {
            ready()
            var wasIn = false
            session.state.collect {
                if (wasIn && it is SessionState.SignedOut) clear()
                wasIn = it is SessionState.SignedIn
            }
        }
    }

    /** Espera a leer lo que quedó de antes */
    suspend fun ready() = change { it }

    suspend fun add(line: CartLine) = change { lines ->
        if (lines.none(line::sameChoice)) lines + line.copy(quantity = line.quantity.coerceAtMost(MAX_PER_LINE))
        else lines.map { if (it.sameChoice(line)) it.copy(quantity = (it.quantity + line.quantity).coerceAtMost(MAX_PER_LINE)) else it }
    }

    /** Con cero, sale del pedido */
    suspend fun setQuantity(line: CartLine, quantity: Int) = change { lines ->
        lines.mapNotNull { if (!it.sameChoice(line)) it else it.copy(quantity = quantity.coerceAtMost(MAX_PER_LINE)).takeIf { quantity > 0 } }
    }

    suspend fun keepOnly(productIds: Set<Int>) = change { lines -> lines.filter { it.productId in productIds } }

    suspend fun clear() = change { emptyList() }

    private suspend fun change(edit: (List<CartLine>) -> List<CartLine>) = lock.withLock {
        val before = if (restored) mutable.value else documents.read<List<CartLine>>(NAME).orEmpty()
        val after = edit(before)
        restored = true
        mutable.value = after
        if (after != before) documents.write(NAME, after)
    }

    companion object {
        const val MAX_PER_LINE = 10
        private const val NAME = "cart"
    }
}
