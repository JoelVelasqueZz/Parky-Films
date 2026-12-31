package com.parkyfilms.app.orders

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.toUiText
import com.parkyfilms.app.common.value
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.orders.TicketsRepository
import com.parkyfilms.core.model.CancelRequest
import com.parkyfilms.core.model.Cancellation
import com.parkyfilms.core.model.ChangeAnswer
import com.parkyfilms.core.model.OrderDetail
import com.parkyfilms.core.model.OrderState
import com.parkyfilms.core.model.money
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class OrderUi(
    val order: OrderDetail? = null,
    val failure: Failure? = null,
    /** Si se puede cancelar y hasta cuándo */
    val policy: Cancellation? = null,
    /** Lo que pasaría al cancelar, a la espera de que la persona confirme */
    val preview: Cancellation? = null,
    /** El reembolso es la respuesta a un cambio de horario del cine */
    val refundsChange: Boolean = false,
    val busy: Boolean = false,
    val message: UiText? = null,
    val done: Boolean = false,
)

@HiltViewModel(assistedFactory = OrderViewModel.Factory::class)
class OrderViewModel @AssistedInject constructor(
    @Assisted private val orderId: String,
    private val api: ParkyApi,
    private val tickets: TicketsRepository,
) : ViewModel() {
    @AssistedFactory
    interface Factory { fun create(orderId: String): OrderViewModel }

    private val mutable = MutableStateFlow(OrderUi())
    val state: StateFlow<OrderUi> = mutable.asStateFlow()

    /** La entrada sigue vigente, aunque ya no se pueda cancelar */
    val hasTicket = tickets.tickets.map { saved -> saved.any { it.orderId == orderId } }.stateIn(viewModelScope, SharingStarted.Eagerly, false)

    init { refresh() }

    fun refresh() { viewModelScope.launch { reload() } }

    fun askToCancel() = act { preview(refundsChange = false) }

    fun askToRefundChange() = act { preview(refundsChange = true) }

    fun dismiss() = mutable.update { it.copy(preview = null) }

    fun acceptChange() = act {
        api.answerChange(orderId, ChangeAnswer.ACCEPT)
        reload()
        syncTickets()
        mutable.update { it.copy(message = UiText.Res(R.string.change_accepted), done = true) }
    }

    /** Cancela con el reembolso que la persona vio. Si ya es otro, el servidor se niega y se vuelve a mostrar */
    fun cancel() {
        val ui = mutable.value
        val shown = ui.preview ?: return
        act {
            val result = load { if (ui.refundsChange) api.answerChange(orderId, ChangeAnswer.REFUND) else api.cancel(orderId, CancelRequest(shown.refund)) }
            if (result is Load.Failed) {
                val changed = (result.failure as? Failure.Rejected)?.code == "REFUND_CHANGED"
                mutable.update { it.copy(preview = null) }
                if (changed) preview(ui.refundsChange) else reload()
                mutable.update { it.copy(message = result.failure.toUiText()) }
                return@act
            }
            mutable.update { it.copy(preview = null) }
            reload()
            syncTickets()
            mutable.update { it.copy(message = if (shown.refund > 0) UiText.Res(R.string.cancelled_refund, money(shown.refund)) else UiText.Res(R.string.cancelled), done = true) }
        }
    }

    private suspend fun preview(refundsChange: Boolean) {
        val terms = api.cancellation(orderId)
        mutable.update {
            if (terms.allowed) it.copy(preview = terms, policy = terms, refundsChange = refundsChange)
            else it.copy(policy = terms, message = terms.reason?.let(UiText::Plain) ?: UiText.Res(R.string.cannot_cancel))
        }
    }

    private suspend fun reload() {
        when (val result = load { api.order(orderId) }) {
            is Load.Ready -> {
                mutable.update { it.copy(order = result.value, failure = null) }
                val policy = if (result.value.state == OrderState.COMPLETED) load { api.cancellation(orderId) }.value else null
                mutable.update { it.copy(policy = policy) }
            }
            is Load.Failed -> mutable.update { it.copy(failure = result.failure) }
            Load.Loading -> Unit
        }
    }

    /** Lo hecho ya vale aunque esto falle: la lista se pone al día la próxima vez */
    private suspend fun syncTickets() { load { tickets.refresh() } }

    private fun act(block: suspend () -> Unit) {
        if (mutable.value.busy) return
        mutable.update { it.copy(busy = true, message = null, done = false) }
        viewModelScope.launch {
            val result = load { block() }
            mutable.update { it.copy(busy = false, message = if (result is Load.Failed) result.failure.toUiText() else it.message) }
        }
    }
}
