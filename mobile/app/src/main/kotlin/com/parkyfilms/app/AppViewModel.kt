package com.parkyfilms.app

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.common.load
import com.parkyfilms.core.data.booking.HoldStore
import com.parkyfilms.core.data.booking.PaymentFlow
import com.parkyfilms.core.data.network.ParkyApi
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
class AppViewModel @Inject constructor(private val store: SessionStore, private val holds: HoldStore, payments: PaymentFlow, private val tickets: TicketsRepository, private val api: ParkyApi) : ViewModel() {
    val session = store.state
    val hold = holds.hold
    val secondsLeft = holds.secondsLeft
    val holdEvents = holds.events

    val paymentPending = payments.pending

    val savedTickets = tickets.tickets.stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    private val asked = MutableStateFlow<String?>(null)
    /** La entrada que pidió abrir un recordatorio */
    val ticketToShow = asked.asStateFlow()

    fun showTicket(orderId: String?) { asked.value = orderId }

    /** Al volver a la app puede haber cambiado lo que quedó a medias */
    fun resume() {
        viewModelScope.launch {
            if (store.current() !is SessionState.SignedIn) return@launch
            if (!holds.paying) holds.load()
            // El comprobante va al correo de la cuenta, y pudo cambiar en la web
            load { store.update(api.verify().user) }
            load { tickets.refresh() }
        }
    }

    fun sessionNoticeShown() { viewModelScope.launch { store.acknowledge() } }
}
