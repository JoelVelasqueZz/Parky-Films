package com.parkyfilms.app.snacks

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.value
import com.parkyfilms.core.data.booking.CartStore
import com.parkyfilms.core.data.booking.HoldStore
import com.parkyfilms.core.data.catalog.SnacksRepository
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.CartLine
import com.parkyfilms.core.model.Hold
import com.parkyfilms.core.model.Product
import com.parkyfilms.core.model.Promotion
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class SnacksState(
    val categories: List<Pair<String, List<Product>>> = emptyList(),
    val lines: List<CartLine> = emptyList(),
    val hold: Hold? = null,
    val loading: Boolean = true,
    val failure: Failure? = null,
    /** Las que descuentan en el bar */
    val promotions: List<Promotion> = emptyList(),
) {
    private val products = categories.flatMap { it.second }.associateBy { it.id }
    val count: Int = lines.sumOf { it.quantity }
    /** Sin cargo por servicio ni impuestos: eso lo suma el servidor al pagar */
    val subtotal: Double = lines.sumOf { products[it.productId]?.priceOf(it) ?: 0.0 } + (hold?.seats?.sumOf { it.price } ?: 0.0)
    fun quantityOf(product: Product): Int = lines.filter { it.productId == product.id }.sumOf { it.quantity }
    fun linesOf(product: Product): List<CartLine> = lines.filter { it.productId == product.id }
}

@HiltViewModel
class SnacksViewModel @Inject constructor(
    private val snacks: SnacksRepository,
    private val cart: CartStore,
    holds: HoldStore,
    private val session: SessionStore,
    private val api: ParkyApi,
) : ViewModel() {
    private val promotions = MutableStateFlow(emptyList<Promotion>())
    private val status = MutableStateFlow<Load<Unit>>(Load.Loading)
    val secondsLeft = holds.secondsLeft
    val signedIn: Boolean get() = session.state.value.user != null

    val state = combine(snacks.products, cart.lines, holds.hold, status, promotions) { products, lines, hold, status, promotions ->
        // Los combos primero: es lo que más se pide
        val categories = products.orEmpty().groupBy { it.category }.toList().sortedBy { (name, items) -> if (items.any { it.combo }) "" else name }
        SnacksState(categories, lines, hold, status == Load.Loading, (status as? Load.Failed)?.failure, promotions)
    }.stateIn(viewModelScope, SharingStarted.Eagerly, SnacksState())

    init { refresh() }

    fun refresh() {
        viewModelScope.launch { status.value = load { snacks.refresh() } }
        // Es un extra: si falla, la carta sigue
        viewModelScope.launch { load { api.promotions() }.value?.let { promotions.value = it.filter(Promotion::forSnacks) } }
    }

    fun add(line: CartLine) { viewModelScope.launch { cart.add(line) } }

    fun setQuantity(line: CartLine, quantity: Int) { viewModelScope.launch { cart.setQuantity(line, quantity) } }
}
