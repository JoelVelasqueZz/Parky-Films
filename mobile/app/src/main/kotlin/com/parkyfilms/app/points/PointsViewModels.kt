package com.parkyfilms.app.points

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
import com.parkyfilms.core.data.network.neverSent
import com.parkyfilms.core.data.network.toFailure
import com.parkyfilms.core.data.points.RedemptionsRepository
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.Level
import com.parkyfilms.core.model.PointsMove
import com.parkyfilms.core.model.Redemption
import com.parkyfilms.core.model.Reward
import com.parkyfilms.core.model.RewardInfo
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import java.io.IOException
import java.time.Instant
import javax.inject.Inject
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class PointsState(
    val balance: Int? = null,
    val level: Level? = null,
    /** De menos a más puntos. `null` hasta la primera respuesta */
    val rewards: List<Reward>? = null,
    val failure: Failure? = null,
    /** La que se está por canjear */
    val chosen: Reward? = null,
    val busy: Boolean = false,
    val message: UiText? = null,
    /** Se cortó al canjear y falta saber si el servidor lo hizo */
    val unsure: Boolean = false,
    /** El código recién obtenido */
    val redeemed: String? = null,
) {
    fun missing(reward: Reward): Int = (reward.points - (balance ?: 0)).coerceAtLeast(0)
}

/** El saldo, el nivel y las recompensas. Cuánto vale todo y quién puede canjear lo decide el servidor */
@HiltViewModel
class PointsViewModel @Inject constructor(private val api: ParkyApi, private val redemptions: RedemptionsRepository, private val session: SessionStore) : ViewModel() {
    private val mutable = MutableStateFlow(PointsState())
    val state = mutable.asStateFlow()
    val signedIn = session.state.map { it.user != null }.stateIn(viewModelScope, SharingStarted.Eagerly, null)
    val codes = redemptions.items.stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    /** Un canje sin respuesta: de qué recompensa, y los códigos que ya había antes de pedirlo */
    private class Doubt(val reward: Reward, val before: Set<String>)
    private var doubt: Doubt? = null

    fun refresh() {
        viewModelScope.launch {
            if (session.current().user == null) {
                mutable.value = PointsState()
                return@launch
            }
            launch { load { redemptions.refresh() } }
            launch {
                val rewards = load { api.rewards().sortedBy { it.points } }
                mutable.update { it.copy(rewards = rewards.value ?: it.rewards, failure = (rewards as? Load.Failed)?.failure) }
            }
            // El nivel va antes: en la semana del cumpleaños trae un regalo que cambia el saldo
            load { api.level() }.value?.let { level -> mutable.update { it.copy(level = level) } }
            count()
        }
    }

    /** Sin conexión no se muestra: un saldo viejo confunde más de lo que ayuda */
    private suspend fun count() {
        val balance = load { api.points().current }.value
        mutable.update { it.copy(balance = balance) }
    }

    fun choose(reward: Reward) = mutable.update { it.copy(chosen = reward, message = if (it.unsure) UiText.Res(R.string.redeem_unsure) else null) }

    fun dismiss() = mutable.update { if (it.busy) it else it.copy(chosen = null, message = null) }

    fun opened() = mutable.update { it.copy(redeemed = null, chosen = null) }

    /** Mientras no se sepa qué pasó con el anterior, solo comprueba */
    fun redeem() {
        val reward = mutable.value.chosen ?: return
        if (mutable.value.busy) return
        mutable.update { it.copy(busy = true, message = null) }
        viewModelScope.launch {
            val problem = doubt?.let { check(it) } ?: if (mutable.value.redeemed == null && doubt == null && !mutable.value.unsure) send(reward) else null
            mutable.update { it.copy(busy = false, message = problem, unsure = doubt != null) }
            count()
        }
    }

    /** @return qué salió mal, o `null` si ya hay código */
    private suspend fun send(reward: Reward): UiText? {
        // Con la lista al día se distingue un canje nuevo de uno anterior si se pierde la respuesta
        (load { redemptions.refresh() } as? Load.Failed)?.let { return it.failure.toUiText() }
        val before = redemptions.items.first().map { it.code }.toSet()
        return try {
            val done = api.redeem(reward.id)
            redemptions.add(Redemption(done.code, RewardInfo(reward.id, reward.name, reward.image), Instant.now(), done.expiresAt))
            finish(done.code)
        } catch (e: IOException) {
            val failure = e.toFailure()
            if (failure is Failure.Rejected || e.neverSent) return failure.toUiText()
            check(Doubt(reward, before).also { doubt = it })
        }
    }

    /** Busca el código que pudo quedar hecho */
    private suspend fun check(open: Doubt): UiText? {
        var answers = 0
        repeat(CHECKS) { i ->
            if (load { redemptions.refresh() } is Load.Ready) {
                answers++
                redemptions.items.first().find { it.reward.id == open.reward.id && it.code !in open.before }?.let { return finish(it.code) }
            }
            // Se mira una vez más: la petición podía seguir en camino
            if (i < CHECKS - 1) delay(WAIT)
        }
        if (answers < 2) return UiText.Res(R.string.redeem_unsure)
        doubt = null
        return UiText.Res(R.string.redeem_not_done)
    }

    private fun finish(code: String): UiText? {
        doubt = null
        mutable.update { it.copy(redeemed = code) }
        return null
    }

    private companion object {
        const val CHECKS = 3
        const val WAIT = 2000L
    }
}

@HiltViewModel(assistedFactory = RedemptionViewModel.Factory::class)
class RedemptionViewModel @AssistedInject constructor(@Assisted private val code: String, private val redemptions: RedemptionsRepository) : ViewModel() {
    @AssistedFactory
    interface Factory { fun create(code: String): RedemptionViewModel }

    /** `null` mientras se lee del teléfono */
    val redemption = redemptions.items.map { list -> list.find { it.code == code } }.stateIn(viewModelScope, SharingStarted.Eagerly, null)

    /** Mientras se enseña, pregunta si ya lo entregaron */
    suspend fun follow() {
        while (redemption.value?.used != true) {
            load { redemptions.refresh() }
            delay(EVERY)
        }
    }

    private companion object {
        const val EVERY = 5000L
    }
}

@HiltViewModel
class RedemptionsViewModel @Inject constructor(private val redemptions: RedemptionsRepository) : ViewModel() {
    val codes = redemptions.items.stateIn(viewModelScope, SharingStarted.Eagerly, null)
    private val status = MutableStateFlow<Load<Unit>>(Load.Loading)
    val loaded = status.asStateFlow()

    fun refresh() { viewModelScope.launch { status.value = load { redemptions.refresh() } } }
}

data class PointsHistoryState(
    val moves: List<PointsMove> = emptyList(),
    val page: Int = 0,
    val hasMore: Boolean = true,
    val loading: Boolean = false,
    val failure: Failure? = null,
)

@HiltViewModel
class PointsHistoryViewModel @Inject constructor(private val api: ParkyApi) : ViewModel() {
    private val mutable = MutableStateFlow(PointsHistoryState())
    val state = mutable.asStateFlow()

    init { more() }

    fun more() {
        val before = mutable.value
        if (before.loading || !before.hasMore) return
        mutable.update { it.copy(loading = true, failure = null) }
        viewModelScope.launch {
            when (val result = load { api.pointsHistory(before.page + 1, PAGE) }) {
                // Un movimiento nuevo corre las páginas: sin esto, uno saldría dos veces
                is Load.Ready -> mutable.update { PointsHistoryState((it.moves + result.value.data).distinctBy(PointsMove::id), before.page + 1, result.value.pagination.hasMore) }
                is Load.Failed -> mutable.update { it.copy(loading = false, failure = result.failure) }
                Load.Loading -> Unit
            }
        }
    }

    private companion object {
        const val PAGE = 20
    }
}

private val PURCHASE = Regex("""Compra - Orden ([0-9a-f]{8})[0-9a-f-]* \((.+)\)""")

/** El servidor escribe el número entero de la compra; aquí va como en «Mis compras» */
fun moveText(concept: String): String = PURCHASE.matchEntire(concept)?.destructured?.let { (order, total) -> "Compra $order, $total" } ?: concept
