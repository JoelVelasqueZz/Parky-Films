package com.parkyfilms.app.orders

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.value
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.model.BarOrderState
import com.parkyfilms.core.model.OrderKind
import com.parkyfilms.core.model.OrderSummary
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class HistoryState(
    val kind: OrderKind = OrderKind.TICKETS,
    val orders: List<OrderSummary> = emptyList(),
    /** En qué va cada pedido del bar reciente */
    val barStates: Map<String, BarOrderState> = emptyMap(),
    val page: Int = 0,
    val hasMore: Boolean = true,
    val loading: Boolean = false,
    val failure: Failure? = null,
)

@HiltViewModel
class HistoryViewModel @Inject constructor(private val api: ParkyApi) : ViewModel() {
    private val mutable = MutableStateFlow(HistoryState())
    val state: StateFlow<HistoryState> = mutable.asStateFlow()
    private var job: Job? = null

    init { more() }

    fun show(kind: OrderKind) {
        if (kind == mutable.value.kind) return
        job?.cancel()
        mutable.value = HistoryState(kind)
        more()
    }

    fun more() {
        val before = mutable.value
        if (before.loading || !before.hasMore) return
        mutable.update { it.copy(loading = true, failure = null) }
        job = viewModelScope.launch {
            when (val result = load { api.orders(before.kind.id, before.page + 1, PAGE) }) {
                is Load.Ready -> {
                    val states = if (before.page == 0) barStates(before.kind) else before.barStates
                    mutable.update {
                        it.copy(
                            // Una compra nueva corre las páginas: sin esto, una saldría dos veces
                            orders = (it.orders + result.value.data).distinctBy { order -> order.id },
                            barStates = states, page = before.page + 1, hasMore = result.value.pagination.hasMore, loading = false,
                        )
                    }
                }
                is Load.Failed -> mutable.update { it.copy(loading = false, failure = result.failure) }
                Load.Loading -> Unit
            }
        }
    }

    /** Al volver a la pantalla: una compra pudo cancelarse. Pone al día lo que se ve, sin perder el sitio */
    fun refresh() {
        val before = mutable.value
        if (before.loading || before.page == 0) return
        job = viewModelScope.launch {
            val fresh = load { api.orders(before.kind.id, 1, PAGE) }.value?.data ?: return@launch
            val states = barStates(before.kind)
            mutable.update {
                if (it.kind != before.kind) return@update it
                val byId = fresh.associateBy { order -> order.id }
                it.copy(orders = (fresh + it.orders.map { old -> byId[old.id] ?: old }).distinctBy { order -> order.id }, barStates = states)
            }
        }
    }

    /** Sin esto el historial se entiende igual, así que su fallo no lo detiene */
    private suspend fun barStates(kind: OrderKind): Map<String, BarOrderState> =
        if (kind == OrderKind.TICKETS) emptyMap() else load { api.barOrders() }.value.orEmpty().associate { it.orderId to it.state }

    private companion object {
        const val PAGE = 20
    }
}
