package com.parkyfilms.app.staff

import androidx.compose.ui.semantics.error
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.common.CinemaClock
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.problems
import com.parkyfilms.app.common.value
import com.parkyfilms.app.scan.ScanViewModel
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.network.neverSent
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.CodeRequest
import com.parkyfilms.core.model.TicketCheck
import com.parkyfilms.core.model.TodayShow
import com.parkyfilms.core.model.atCinema
import dagger.hilt.android.lifecycle.HiltViewModel
import java.io.IOException
import java.time.Duration
import java.time.LocalDateTime
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Qué se le dice a quien está en la puerta */
sealed interface DoorResult {
    /** [maybeOurs]: figura usada, pero pudo ser un intento de este teléfono que se quedó sin respuesta */
    data class Answer(val check: TicketCheck, val maybeOurs: Boolean = false) : DoorResult

    /** No salió del teléfono */
    data object NotSent : DoorResult

    /** Se cortó esperando la respuesta: pudo quedar registrada */
    data object Unsure : DoorResult
}

data class DoorShows(val shows: List<TodayShow>? = null, val failure: Failure? = null)

/** Valida entradas. Quién puede pasar lo decide el servidor: sin su respuesta, la app nunca dice que sí */
@HiltViewModel
class DoorViewModel @Inject constructor(private val api: ParkyApi, private val session: SessionStore, private val clock: CinemaClock) : ScanViewModel() {
    private val shown = MutableStateFlow<DoorResult?>(null)
    val result = shown.asStateFlow()

    private val today = MutableStateFlow(DoorShows())
    val shows = today.asStateFlow()

    private var last = ""
    /** Los códigos que se quedaron sin respuesta, y cuándo se enviaron */
    private val doubtful = mutableMapOf<String, LocalDateTime>()

    fun refresh() { viewModelScope.launch { count() } }

    private suspend fun count() {
        val result = load { api.todayShows() }
        today.update {
            when (result) {
                is Load.Ready -> DoorShows(result.value.sortedBy(TodayShow::finished))
                is Load.Failed -> it.copy(failure = result.failure)
                Load.Loading -> it
            }
        }
    }

    override fun read(text: String) = validate(text)
    fun send() = validate(mutable.value[CODE].trim())
    fun again() = validate(last)
    fun close() { shown.value = null }

    private fun validate(code: String) = submit({ problems(CODE to UiText.Res(R.string.check_ticket_code).takeIf { code.isEmpty() }) }) {
        last = code
        shown.value = null
        shown.value = ask(code)
        set(CODE, "")
        viewModelScope.launch { count() }
        true
    }

    private suspend fun ask(code: String): DoorResult {
        val key = code.uppercase().removePrefix("PF-T1:").filter(Char::isLetterOrDigit)
        val sentAt = clock.now()
        return try {
            val check = api.validateTicket(CodeRequest(code))
            val tried = doubtful.remove(key)
            // El reloj del teléfono puede ir algo adelantado
            DoorResult.Answer(check, tried != null && check.usedAt != null && check.usedAt!!.atCinema() >= tried.minus(CLOCK_MARGIN))
        } catch (e: ApiException) {
            if (e.status < 500) {
                session.closeStaffIfLost(e, api)
                throw e
            }
            doubt(key, sentAt)
        } catch (e: IOException) {
            if (e.neverSent) DoorResult.NotSent else doubt(key, sentAt)
        }
    }

    private fun doubt(key: String, sentAt: LocalDateTime): DoorResult {
        doubtful.putIfAbsent(key, sentAt)
        return DoorResult.Unsure
    }

    private companion object {
        val CLOCK_MARGIN: Duration = Duration.ofMinutes(5)
    }
}

/** Si el servidor dice que ya no es del personal, se actualiza la cuenta: con eso se cierra el modo empleado */
internal suspend fun SessionStore.closeStaffIfLost(error: ApiException, api: ParkyApi) {
    if (error.code == "INSUFFICIENT_PERMISSIONS") load { update(api.verify().user) }
}
