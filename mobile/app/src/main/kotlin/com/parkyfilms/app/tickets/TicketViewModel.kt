package com.parkyfilms.app.tickets

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.value
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.orders.TicketsRepository
import com.parkyfilms.core.model.Ticket
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.time.Instant
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class TicketState(
    val ticket: Ticket? = null,
    val loading: Boolean = true,
    val failure: Failure? = null,
    /** Hasta cuándo se puede cancelar, si se puede */
    val cancelUntil: Instant? = null,
)

@HiltViewModel(assistedFactory = TicketViewModel.Factory::class)
class TicketViewModel @AssistedInject constructor(
    @Assisted private val orderId: String,
    private val api: ParkyApi,
    private val tickets: TicketsRepository,
    private val reminders: Reminders,
) : ViewModel() {
    @AssistedFactory
    interface Factory { fun create(orderId: String): TicketViewModel }

    private val status = MutableStateFlow<Load<Unit>>(Load.Loading)
    private val deadline = MutableStateFlow<Instant?>(null)

    val state = combine(tickets.tickets, status, deadline) { saved, status, deadline ->
        TicketState(saved.find { it.orderId == orderId }, status == Load.Loading, (status as? Load.Failed)?.failure, deadline)
    }.stateIn(viewModelScope, SharingStarted.Eagerly, TicketState())

    val reminderMinutes = reminders.minutes.stateIn(viewModelScope, SharingStarted.Eagerly, null)
    val offersReminder = reminders.offered.map { !it }.stateIn(viewModelScope, SharingStarted.Eagerly, false)
    val remindersAllowed: Boolean get() = reminders.allowed

    init { refresh() }

    fun refresh() {
        status.value = Load.Loading
        viewModelScope.launch { status.value = load { tickets.refresh() } }
        viewModelScope.launch { deadline.value = load { api.cancellation(orderId) }.value?.takeIf { it.allowed }?.deadline }
    }

    fun reminderOffered() { viewModelScope.launch { reminders.markOffered() } }
}
