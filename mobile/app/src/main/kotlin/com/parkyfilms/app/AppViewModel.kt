package com.parkyfilms.app

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.core.data.booking.HoldStore
import com.parkyfilms.core.data.booking.PaymentFlow
import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.SessionStore
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** Lo que afecta a toda la app, esté en la pantalla que esté */
@HiltViewModel
class AppViewModel @Inject constructor(private val store: SessionStore, private val holds: HoldStore, private val payments: PaymentFlow) : ViewModel() {
    val session = store.state
    val hold = holds.hold
    val secondsLeft = holds.secondsLeft
    val holdEvents = holds.events

    private val pending = MutableStateFlow(false)
    /** Quedó un cobro del que no se sabe el resultado */
    val paymentPending = pending.asStateFlow()

    /** Al volver a la app puede haber cambiado lo que quedó a medias */
    fun resume() {
        viewModelScope.launch {
            val signedIn = store.current() is SessionState.SignedIn
            pending.value = signedIn && !holds.paying && payments.isPending()
            if (signedIn && !holds.busy) holds.load()
        }
    }
}
