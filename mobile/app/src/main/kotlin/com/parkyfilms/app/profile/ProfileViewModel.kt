package com.parkyfilms.app.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.value
import com.parkyfilms.core.data.account.AuthRepository
import com.parkyfilms.core.data.booking.PaymentFlow
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.orders.TicketsRepository
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.Points
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

@HiltViewModel
class ProfileViewModel @Inject constructor(private val auth: AuthRepository, private val api: ParkyApi, private val payments: PaymentFlow, tickets: TicketsRepository) : ViewModel() {
    val session = auth.state
    val tickets = tickets.tickets.stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    private val balance = MutableStateFlow<Points?>(null)
    val points = balance.asStateFlow()

    /** Sin conexión no se muestran: un saldo viejo confunde más de lo que ayuda */
    fun refresh() { viewModelScope.launch { balance.value = if (auth.state.value.user == null) null else load { api.points() }.value } }

    fun signOut() { 
        viewModelScope.launch {
            auth.signOut()
            payments.finish()
            balance.value = null
        }
     }
}
