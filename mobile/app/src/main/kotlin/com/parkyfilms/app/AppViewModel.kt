package com.parkyfilms.app

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.common.load
import com.parkyfilms.core.data.booking.HoldStore
import com.parkyfilms.core.data.booking.PaymentFlow
import com.parkyfilms.core.data.orders.TicketsRepository
import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.SessionStore
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** Lo que afecta a toda la app, esté en la pantalla que esté */
@HiltViewModel
class AppViewModel @Inject constructor(private val store: SessionStore, private val holds: HoldStore, private val payments: PaymentFlow, private val tickets: TicketsRepository) : ViewModel() {
    val session = store.state
    val hold = holds.hold
    val secondsLeft = holds.secondsLeft
    val holdEvents = holds.events

    private val pending = MutableStateFlow(false)
    /** Quedó un cobro del que no se sabe el resultado */
    val paymentPending = pending.asStateFlow()

    val savedTickets = tickets.tickets.stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    private val asked = MutableStateFlow<String?>(null)
    /** La entrada que pidió abrir un recordatorio */
    val ticketToShow = asked.asStateFlow()

    fun showTicket(orderId: String?) { asked.value = orderId }

    /** Al volver a la app puede haber cambiado lo que quedó a medias */
    fun resume() {
        viewModelScope.launch {
            val signedIn = store.current() is SessionState.SignedIn
            pending.value = signedIn && !holds.paying && payments.isPending()
            if (!signedIn) return@launch
            if (!holds.busy) holds.load()
            load { tickets.refresh() }
        }
    }
}
