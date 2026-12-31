package com.parkyfilms.core.data.booking

import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.Hold
import com.parkyfilms.core.model.HoldRequest
import com.parkyfilms.core.model.HoldState
import com.parkyfilms.core.model.SeatRequest
import java.io.IOException
import java.time.Duration
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

/** Milisegundos desde que se encendió el teléfono: nadie puede cambiarlos en Ajustes */
fun interface Uptime {
    fun millis(): Long
}

sealed interface HoldEvent {
    data object OneMinuteLeft : HoldEvent
    data object Expired : HoldEvent
}

/** Los asientos apartados mientras se compra. El tiempo lo marca el servidor */
@Singleton
class HoldStore @Inject constructor(
    private val api: ParkyApi,
    session: SessionStore,
    private val payments: PaymentFlow,
    private val uptime: Uptime,
    private val scope: CoroutineScope,
) {
    /** El teléfono cuenta desde que recibió la reserva lo que el servidor dijo que quedaba */
    private data class Timed(val hold: Hold, val deadline: Long)

    private val timed = MutableStateFlow<Timed?>(null)
    private val current = MutableStateFlow<Hold?>(null)
    val hold: StateFlow<Hold?> = current.asStateFlow()

    private val seconds = MutableStateFlow(0)
    val secondsLeft: StateFlow<Int> = seconds.asStateFlow()

    private val mutableEvents = MutableSharedFlow<HoldEvent>(extraBufferCapacity = 4)
    val events: SharedFlow<HoldEvent> = mutableEvents.asSharedFlow()

    /** Se está cobrando desde este teléfono */
    @Volatile var paying = false

    /** Mientras se cobra, o no se sabe si se cobró, la reserva no vence: la conserva el servidor */
    val busy: Boolean get() = paying || payments.pending.value || current.value?.state == HoldState.PAYING

    init {
        scope.launch { timed.collectLatest { if (it != null) countDown(it) } }
        scope.launch {
            session.state.map { it.user?.id }.distinctUntilChanged().collect { if (it == null) set(null) else load() }
        }
    }

    /** La reserva vigente según el servidor. Si no responde, se queda la que había */
    suspend fun load(): Hold? {
        try { set(api.currentHold().data) } catch (_: IOException) { }
        return current.value
    }

    /** Aparta todos los asientos o ninguno. Cambiarlos en la misma función no reinicia el tiempo */
    suspend fun reserve(showtimeId: String, seats: List<SeatRequest>): Hold =
        api.reserve(HoldRequest(showtimeId, seats)).also(::set)

    /** Llega al servidor aunque la pantalla que lo pidió se cierre. Si no contesta, vencen solos */
    fun release() {
        val hold = current.value ?: return
        set(null)
        scope.launch { try { api.release(hold.id) } catch (_: IOException) { } }
    }

    /** La reserva ya no existe: se pagó */
    fun forget() = set(null)

    private fun set(hold: Hold?) {
        val next = hold?.let { Timed(it, uptime.millis() + Duration.between(it.serverTime, it.expiresAt).toMillis()) }
        seconds.value = next?.left() ?: 0
        current.value = hold
        timed.value = next
    }

    private fun Timed.left(): Int = ((deadline - uptime.millis() + 999) / 1000).coerceAtLeast(0).toInt()

    private suspend fun countDown(timed: Timed) {
        while (true) {
            val before = seconds.value
            val left = timed.left()
            seconds.value = left
            if (!busy) {
                if (left == 0) {
                    set(null)
                    mutableEvents.emit(HoldEvent.Expired)
                    return
                }
                if (before > WARNING && left <= WARNING) mutableEvents.emit(HoldEvent.OneMinuteLeft)
            }
            delay(((timed.deadline - uptime.millis() - 1).mod(1000L) + 1))
        }
    }

    private companion object {
        const val WARNING = 60
    }
}
