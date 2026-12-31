package com.parkyfilms.app.booking

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.toUiText
import com.parkyfilms.core.data.booking.HoldStore
import com.parkyfilms.core.data.catalog.CatalogRepository
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.Rates
import com.parkyfilms.core.model.Seat
import com.parkyfilms.core.model.SeatRequest
import com.parkyfilms.core.model.ShowtimeDetail
import com.parkyfilms.core.model.TicketType
import com.parkyfilms.core.model.ticketPrice
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class SeatRow(val letter: String, val seats: List<Seat>)

/** Un asiento elegido. El precio es para mostrar: el servidor lo confirma al reservar */
data class SeatChoice(val seat: Seat, val type: TicketType, val price: Double)

data class SeatsState(
    val showtime: ShowtimeDetail? = null,
    val rows: List<SeatRow> = emptyList(),
    /** En el orden en que se eligieron */
    val choices: List<SeatChoice> = emptyList(),
    val rates: Rates = Rates(),
    val loading: Boolean = true,
    val failure: Failure? = null,
    val message: UiText? = null,
    val reserving: Boolean = false,
    val reserved: Boolean = false,
) {
    val started: Boolean get() = showtime?.started == true
    val columns: Int get() = rows.maxOfOrNull { row -> row.seats.maxOf { it.number } } ?: 0
    val total: Double get() = choices.sumOf { it.price }
    val types: List<TicketType> get() = TicketType.entries.filter { it != TicketType.CHILD || showtime?.adultsOnly != true }
}

@HiltViewModel(assistedFactory = SeatsViewModel.Factory::class)
class SeatsViewModel @AssistedInject constructor(
    @Assisted private val showtimeId: String,
    private val api: ParkyApi,
    private val holds: HoldStore,
    private val catalog: CatalogRepository,
    private val session: SessionStore,
) : ViewModel() {
    @AssistedFactory
    interface Factory { fun create(showtimeId: String): SeatsViewModel }

    private val mutable = MutableStateFlow(SeatsState())
    val state = mutable.asStateFlow()
    val hold = holds.hold
    val secondsLeft = holds.secondsLeft
    val signedIn: Boolean get() = session.state.value.user != null
    private var job: Job? = null

    init {
        refresh()
        // Se soltaron o vencieron: quizá ya no estén libres
        viewModelScope.launch { holds.hold.drop(1).filter { it == null }.collect { refresh() } }
    }

    fun refresh() {
        viewModelScope.launch {
            val result = load {
                coroutineScope {
                    val showtime = async { api.showtime(showtimeId) }
                    val rates = async { catalog.rates() }
                    // Los asientos que ya son de esta persona llegan libres
                    val seats = async { api.seats(showtimeId) }
                    Triple(showtime.await(), rates.await(), seats.await())
                }
            }
            when (result) {
                is Load.Ready -> show(result.value.first, result.value.second, result.value.third)
                is Load.Failed -> mutable.update { it.copy(loading = false, failure = result.failure) }
                Load.Loading -> Unit
            }
        }
    }

    private fun show(showtime: ShowtimeDetail, rates: Rates, seats: List<Seat>) = mutable.update { old ->
        val held = holds.hold.value?.takeIf { old.showtime == null && it.showtime.id == showtimeId }
        val wanted = held?.seats?.map { it.seatId to it.type } ?: old.choices.map { it.seat.id to it.type }
        old.copy(
            showtime = showtime,
            rates = rates,
            loading = false,
            failure = null,
            rows = if (showtime.started) emptyList() else seats.groupBy { it.row }.toSortedMap().map { (letter, row) -> SeatRow(letter, row.sortedBy { it.number }) },
            choices = wanted.mapNotNull { (id, type) -> seats.find { it.id == id && it.available }?.let { choice(it, type, rates) } },
        )
    }

    private fun choice(seat: Seat, type: TicketType, rates: Rates) = SeatChoice(seat, type, ticketPrice(seat.price, type, rates))

    fun toggle(seat: Seat) = mutable.update { old ->
        when {
            old.choices.any { it.seat.id == seat.id } -> old.copy(choices = old.choices.filter { it.seat.id != seat.id }, message = null)
            !seat.available -> old
            old.choices.size >= old.rates.maxTickets -> old.copy(message = UiText.Res(R.string.max_seats, old.rates.maxTickets))
            else -> old.copy(choices = old.choices + choice(seat, TicketType.ADULT, old.rates), message = null)
        }
    }

    fun setType(seatId: Int, type: TicketType) = mutable.update { old ->
        old.copy(choices = old.choices.map { if (it.seat.id == seatId) choice(it.seat, type, old.rates) else it })
    }

    fun reserve() {
        val choices = mutable.value.choices
        if (job?.isActive == true || choices.isEmpty()) return
        mutable.update { it.copy(reserving = true, message = null) }
        job = viewModelScope.launch {
            when (val result = load { holds.reserve(showtimeId, choices.map { SeatRequest(it.seat.id, it.type) }) }) {
                is Load.Failed -> {
                    mutable.update { it.copy(reserving = false, message = result.failure.toUiText()) }
                    // Alguien se adelantó: se actualiza la sala y se conservan los que siguen libres
                    if (result.failure is Failure.Rejected) refresh()
                }
                else -> mutable.update { it.copy(reserving = false, reserved = true) }
            }
        }
    }

    /** Ya se pasó a la siguiente pantalla */
    fun moved() = mutable.update { it.copy(reserved = false) }

    fun release() { viewModelScope.launch { holds.release() } }
}
