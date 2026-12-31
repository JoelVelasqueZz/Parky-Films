package com.parkyfilms.app.pickup

import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.common.CinemaClock
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.problems
import com.parkyfilms.app.common.text
import com.parkyfilms.app.common.today
import com.parkyfilms.app.orders.ACTIVE
import com.parkyfilms.app.scan.ScanViewModel
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.orders.BarOrdersRepository
import com.parkyfilms.core.model.BarOrder
import com.parkyfilms.core.model.BarOrderState
import com.parkyfilms.core.model.BarRequest
import dagger.hilt.android.lifecycle.HiltViewModel
import java.io.IOException
import javax.inject.Inject
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class PickupState(
    /** Lo que queda por retirar, primero lo que ya se puede recoger. `null` hasta la primera respuesta */
    val orders: List<BarOrder>? = null,
    /** Lo pagado que ya toca y nadie prepara todavía */
    val due: List<BarOrder> = emptyList(),
    /** Lo que se ve es lo último que se supo */
    val failure: Failure? = null,
) {
    val waiting: Boolean get() = due.isNotEmpty()
}

private val FROM_LINK = Regex("""[?&]codigo=([^&#\s]+)""")
private val ALONE = Regex("""[A-Za-z0-9]{6}""")

/** El código de la pantalla del bar: viene en un enlace, o suelto si se escribe. `null` si el QR es de otra cosa */
fun screenCode(text: String): String? {
    val clean = text.trim()
    return (FROM_LINK.find(clean)?.groupValues?.get(1) ?: clean.takeIf(ALONE::matches))?.uppercase()
}

@HiltViewModel
class PickupViewModel @Inject constructor(private val api: ParkyApi, private val saved: BarOrdersRepository, private val clock: CinemaClock) : ScanViewModel() {
    private val shown = MutableStateFlow(PickupState())
    val pickup = shown.asStateFlow()

    fun refresh() { viewModelScope.launch { update() } }

    /** Pregunta cómo va mientras la pantalla está a la vista */
    suspend fun follow() {
        while (true) {
            update()
            delay(EVERY)
        }
    }

    /** Lo que se vio pendiente se queda a la vista al entregarse: así se sabe que terminó */
    private val seen = mutableSetOf<String>()

    private suspend fun update() {
        if (shown.value.orders == null) saved.orders.first().takeIf { list -> list.any { it.state in ACTIVE } }?.let(::show)
        when (val result = load { saved.refresh() }) {
            is Load.Failed -> shown.update { it.copy(failure = result.failure) }
            else -> show(saved.orders.first())
        }
    }

    private fun show(all: List<BarOrder>) {
        seen += all.filter { it.state in ACTIVE }.map { it.orderId }
        val orders = all.filter { it.orderId in seen }.sortedWith(compareBy({ order -> TURN.indexOf(order.state).takeIf { it >= 0 } ?: TURN.size }, { order -> order.day }))
        // El servidor decide si aún se puede: pasada la medianoche, la función de anoche puede seguir
        shown.value = PickupState(orders, orders.filter { it.state == BarOrderState.PAID && it.day <= clock.today })
    }

    override fun read(text: String) { screenCode(text)?.let(::request) ?: say(R.string.not_the_bar_screen) }

    fun send() = request(mutable.value[CODE].trim().uppercase())

    private fun request(code: String) = submit({ problems(CODE to UiText.Res(R.string.check_bar_code).takeIf { code.isEmpty() }) }) {
        try {
            api.requestBarOrders(BarRequest(code))
        } catch (e: IOException) {
            // La respuesta pudo perderse con el pedido ya en marcha: manda lo que diga el servidor
            update()
            if (e is ApiException || shown.value.waiting || shown.value.failure != null) throw e
        }
        update()
        set(CODE, "")
        true
    }

    private companion object {
        const val EVERY = 10_000L
        val TURN = listOf(BarOrderState.READY, BarOrderState.PREPARING, BarOrderState.PAID)
    }
}
