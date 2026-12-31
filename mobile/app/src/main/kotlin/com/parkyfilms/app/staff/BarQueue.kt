package com.parkyfilms.app.staff

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.resolve
import com.parkyfilms.app.common.text
import com.parkyfilms.app.common.toUiText
import com.parkyfilms.app.navigation.Snacks
import com.parkyfilms.app.orders.StateText
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.network.neverSent
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.BarAdvance
import com.parkyfilms.core.model.BarOrder
import com.parkyfilms.core.model.BarOrderState
import com.parkyfilms.core.model.atCinema
import dagger.hilt.android.lifecycle.HiltViewModel
import java.io.IOException
import java.time.Instant
import javax.inject.Inject
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class BarQueueState(
    /** `null` hasta la primera respuesta */
    val orders: List<BarOrder>? = null,
    /** Lo que se ve es lo último que se supo */
    val failure: Failure? = null,
    /** El pedido que se está cambiando */
    val busy: String? = null,
    val problem: UiText? = null,
)

/** Los pedidos del bar de hoy. Cada paso lo decide el servidor: aquí solo se pide el siguiente */
@HiltViewModel
class BarQueueViewModel @Inject constructor(private val api: ParkyApi, private val session: SessionStore) : ViewModel() {
    private val mutable = MutableStateFlow(BarQueueState())
    val state = mutable.asStateFlow()

    /** Una lista pedida antes de un cambio ya no vale */
    private var turn = 0

    fun refresh() { viewModelScope.launch { update() } }

    /** Se renueva mientras la pantalla está a la vista */
    suspend fun follow() {
        while (true) {
            if (mutable.value.busy == null) update()
            delay(EVERY)
        }
    }

    private suspend fun update() {
        val mine = ++turn
        val result = load { guarded { api.barQueue() } }
        if (mine != turn) return
        val before = mutable.value.orders?.map(::place)
        mutable.update {
            when (result) {
                is Load.Ready -> it.copy(orders = result.value, failure = null, problem = it.problem.takeIf { problem -> problem !in NETWORK })
                is Load.Failed -> it.copy(failure = result.failure)
                Load.Loading -> it
            }
        }
        if (before != null && before != mutable.value.orders?.map(::place)) calm()
    }

    /** La lista acaba de moverse: el pedido bajo el dedo puede ser otro */
    private var calming: Job? = null
    private fun calm() {
        calming?.cancel()
        calming = viewModelScope.launch { delay(SETTLE) }
    }

    private fun place(order: BarOrder) = order.orderId to order.state

    private suspend fun <T> guarded(call: suspend () -> T): T = try { call() } catch (e: ApiException) {
        session.closeStaffIfLost(e, api)
        throw e
    }

    fun advance(order: BarOrder) {
        val next = order.state.next ?: return
        if (mutable.value.busy != null || calming?.isActive == true) return
        turn++
        mutable.update { it.copy(busy = order.orderId, problem = null) }
        viewModelScope.launch {
            var lost = false
            val result = load {
                try { guarded { api.advanceBarOrder(order.orderId, BarAdvance(next)) } } catch (e: IOException) {
                    lost = if (e is ApiException) e.status >= 500 else !e.neverSent
                    throw e
                }
            }
            update()
            val failure = (result as? Load.Failed)?.failure
            val now = mutable.value
            val problem = when {
                failure == null -> null
                // Se perdió la respuesta: lo que diga la lista es lo que pasó
                lost && now.failure == null -> R.string.order_not_changed.takeIf { now.orders?.find { it.orderId == order.orderId }?.state == order.state }?.let { UiText.Res(it) }
                lost -> UiText.Res(R.string.order_unsure)
                failure is Failure.Rejected && failure.code == "INVALID_STATE" -> UiText.Res(R.string.order_moved)
                else -> failure.toUiText()
            }
            mutable.update { it.copy(problem = problem) }
            // El pedido cambió de grupo y otro ocupa su lugar: un segundo toque no debe alcanzarlo
            delay(SETTLE)
            mutable.update { it.copy(busy = null) }
        }
    }

    private companion object {
        const val EVERY = 10_000L
        const val SETTLE = 600L

        /** Dejan de ser verdad en cuanto llega la lista */
        val NETWORK = setOf(UiText.Res(R.string.order_unsure), UiText.Res(R.string.error_offline))
    }
}

private val GROUPS = listOf(
    BarOrderState.PREPARING to R.string.queue_preparing,
    BarOrderState.READY to R.string.queue_ready,
    BarOrderState.PAID to R.string.queue_paid,
    BarOrderState.DELIVERED to R.string.queue_delivered,
)

@Composable
fun BarQueue(model: BarQueueViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val lifecycle = LocalLifecycleOwner.current
    LaunchedEffect(model, lifecycle) { lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) { model.follow() } }
    val orders = state.orders
    val failure = state.failure
    Column(Modifier.fillMaxSize()) {
        // Arriba y fijo: el pedido del que se habla pudo cambiar de sitio
        if (state.problem != null || (orders != null && failure != null)) Notice(
            state.problem?.resolve() ?: failure!!.text(), Modifier.padding(horizontal = ParkyTheme.margin, vertical = 10.dp),
            if (state.problem == null && failure == Failure.Offline) NoticeKind.Offline else NoticeKind.Error,
        )
        when {
            orders == null && failure != null -> FailureState(failure, model::refresh)
            orders == null -> Column(Modifier.padding(ParkyTheme.margin).loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(12.dp)) { repeat(4) { Skeleton(Modifier.fillMaxWidth().height(96.dp)) } }
            orders.isEmpty() -> MessageState(ParkyIcon.Snacks, stringResource(R.string.queue_empty), stringResource(R.string.queue_empty_help))
            else -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = ParkyTheme.margin, end = ParkyTheme.margin, bottom = 24.dp + WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding())) {
                for ((group, title) in GROUPS) {
                    val list = orders.filter { it.state == group }
                    if (list.isEmpty()) continue
                    item(key = group.name) { SectionTitle(stringResource(title, list.size), Modifier.padding(top = 20.dp)) }
                    items(list, key = { it.orderId }) { order -> QueueRow(order, state.busy) { model.advance(order) } }
                }
            }
        }
    }
}

@Composable
private fun QueueRow(order: BarOrder, busy: String?, onAdvance: () -> Unit) {
    val delivered = order.state == BarOrderState.DELIVERED
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    Column(Modifier.fillMaxWidth().padding(vertical = 14.dp), Arrangement.spacedBy(6.dp)) {
        Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(2.dp)) {
            Text(stringResource(R.string.order_number, order.number), color = if (delivered) muted else ParkyTheme.colors.title, style = dataStyle(if (delivered) 18.sp else 24.sp))
            Text(order.products, color = if (delivered) muted else MaterialTheme.colorScheme.onSurface, style = if (delivered) MaterialTheme.typography.bodyMedium else MaterialTheme.typography.bodyLarge)
            if (!delivered && order.day < Instant.now().atCinema().toLocalDate()) StateText(R.string.queue_late, NoticeKind.Attention)
        }
        val (label, kind) = when (order.state) {
            BarOrderState.PAID -> R.string.queue_prepare to ButtonKind.Secondary
            BarOrderState.PREPARING -> R.string.queue_mark_ready to ButtonKind.Primary
            BarOrderState.READY -> R.string.queue_deliver to ButtonKind.Primary
            else -> return@Column
        }
        val said = stringResource(R.string.queue_action, stringResource(label), order.number.toList().joinToString(" "))
        ParkyButton(stringResource(label), onAdvance, Modifier.fillMaxWidth().semantics { contentDescription = said }, kind, enabled = busy == null || busy == order.orderId, busy = busy == order.orderId, busyLabel = stringResource(R.string.working))
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
}
