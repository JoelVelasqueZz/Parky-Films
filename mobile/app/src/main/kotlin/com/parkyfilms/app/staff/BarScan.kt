package com.parkyfilms.app.staff

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.auth.Field
import com.parkyfilms.app.auth.FormFailure
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.problems
import com.parkyfilms.app.common.rememberFormFocus
import com.parkyfilms.app.scan.CodeScanner
import com.parkyfilms.app.scan.ScanViewModel
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.network.neverSent
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.BarCheck
import com.parkyfilms.core.model.BarOrder
import com.parkyfilms.core.model.BarScanned
import com.parkyfilms.core.model.CodeRequest
import com.parkyfilms.core.model.atCinema
import com.parkyfilms.core.model.clock
import com.parkyfilms.core.model.dayInText
import dagger.hilt.android.lifecycle.HiltViewModel
import java.io.IOException
import java.time.Instant
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Qué se le dice a quien atiende el bar al leer una compra */
sealed interface BarScan {
    data class Answer(val check: BarCheck) : BarScan

    /** No salió del teléfono */
    data object NotSent : BarScan

    /** Se cortó esperando la respuesta. Leerla otra vez no la empieza dos veces */
    data object Unsure : BarScan
}

/** Lee el QR de una compra para preparar sus snacks. Si toca hoy, el servidor la pasa a preparación */
@HiltViewModel
class BarScanViewModel @Inject constructor(private val api: ParkyApi, private val session: SessionStore) : ScanViewModel() {
    private val shown = MutableStateFlow<BarScan?>(null)
    val result = shown.asStateFlow()

    private var last = ""

    override fun read(text: String) = check(text)
    fun send() = check(mutable.value[CODE].trim())
    fun again() = check(last)
    fun close() { shown.value = null }

    private fun check(code: String) = submit({ problems(CODE to UiText.Res(R.string.check_ticket_code).takeIf { code.isEmpty() }) }) {
        last = code
        shown.value = null
        shown.value = try {
            BarScan.Answer(api.scanBarOrder(CodeRequest(code)))
        } catch (e: ApiException) {
            if (e.status < 500) {
                session.closeStaffIfLost(e, api)
                throw e
            }
            BarScan.Unsure
        } catch (e: IOException) {
            if (e.neverSent) BarScan.NotSent else BarScan.Unsure
        }
        set(CODE, "")
        true
    }
}

/** Encima de la cola: leer una compra. El código solo ocupa sitio si hace falta escribirlo */
@Composable
fun BarScanner(model: BarScanViewModel, scanner: CodeScanner) {
    val form by model.state.collectAsStateWithLifecycle()
    var writing by rememberSaveable { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().padding(horizontal = ParkyTheme.margin).padding(top = 16.dp), Arrangement.spacedBy(10.dp)) {
        FormFailure(form.failure)
        ParkyButton(stringResource(R.string.scan_purchase), { model.scan(scanner) }, Modifier.fillMaxWidth(), busy = form.busy, busyLabel = stringResource(R.string.working), icon = ParkyIcon.Scan)
        if (writing) {
            val focus = rememberFormFocus(form, ScanViewModel.CODE)
            model.Field(form, ScanViewModel.CODE, stringResource(R.string.purchase_code), focus, help = stringResource(R.string.ticket_code_help), capitalization = KeyboardCapitalization.Characters, onDone = model::send)
            ParkyButton(stringResource(R.string.find_purchase), model::send, Modifier.fillMaxWidth(), ButtonKind.Secondary, enabled = !form.busy)
        } else ParkyTextButton(stringResource(R.string.write_code), { writing = true })
    }
}

private val BarScanned.tone: Tone get() = when (this) {
    BarScanned.STARTED, BarScanned.READY -> Tone.Pass
    BarScanned.PREPARING, BarScanned.DELIVERED -> Tone.Used
    else -> Tone.Invalid
}

private val BarScanned.title: Int @StringRes get() = when (this) {
    BarScanned.STARTED -> R.string.bar_scan_started
    BarScanned.READY -> R.string.bar_scan_ready
    BarScanned.PREPARING -> R.string.bar_scan_preparing
    BarScanned.DELIVERED -> R.string.bar_scan_delivered
    BarScanned.OTHER_DAY -> R.string.bar_scan_other_day
    BarScanned.NOT_COLLECTED -> R.string.bar_scan_expired
    BarScanned.CANCELLED -> R.string.bar_scan_cancelled
    BarScanned.NO_SNACKS -> R.string.bar_scan_no_snacks
    BarScanned.FAKE -> R.string.not_valid
}

/** @param onDeliver entregar el pedido que ya estaba listo */
@Composable
fun BarScanPage(result: BarScan, onClose: () -> Unit, onAgain: () -> Unit, onNext: () -> Unit, onDeliver: (BarOrder) -> Unit) {
    val check = (result as? BarScan.Answer)?.check
    val order = check?.order
    val ready = order?.takeIf { check.result == BarScanned.READY }
    ResultPage(
        result, check?.result?.tone ?: Tone.Unknown,
        when { check == null -> R.string.check_again; ready != null -> R.string.queue_deliver; else -> R.string.scan_next },
        { if (check == null) onAgain() else if (ready != null) onDeliver(ready) else onNext() },
        // «Listo» aquí se confundiría con el estado del pedido
        when { check == null -> R.string.cancel; ready != null -> R.string.close; else -> R.string.done }, onClose,
    ) {
        Column(Modifier.semantics(mergeDescendants = true) { heading(); liveRegion = LiveRegionMode.Assertive }, Arrangement.spacedBy(8.dp)) {
            Text(stringResource(check?.result?.title ?: if (result == BarScan.NotSent) R.string.not_checked else R.string.bar_scan_unsure), style = MaterialTheme.typography.displayLarge)
            val today = Instant.now().atCinema().toLocalDate()
            val detail = when (check?.result) {
                null -> stringResource(if (result == BarScan.NotSent) R.string.bar_scan_not_sent_help else R.string.bar_scan_unsure_help)
                BarScanned.OTHER_DAY -> order?.let { stringResource(R.string.bar_scan_for_day, dayInText(it.day, today)) }
                BarScanned.DELIVERED -> order?.deliveredAt?.atCinema()?.let { stringResource(R.string.bar_scan_delivered_at, dayInText(it.toLocalDate(), today), clock(it.toLocalTime())) }
                BarScanned.NO_SNACKS -> stringResource(R.string.bar_scan_no_snacks_help)
                BarScanned.FAKE -> stringResource(R.string.bar_scan_fake)
                else -> null
            }
            detail?.let { Text(it, style = MaterialTheme.typography.titleLarge) }
        }
        order?.let {
            Text(it.products.replace(" × ", " "), Modifier.padding(top = 12.dp), style = MaterialTheme.typography.headlineLarge)
            Text(stringResource(R.string.order_number, it.number), Modifier.semantics { contentDescription = it.number.toList().joinToString(" ") }, style = dataStyle(28.sp))
        }
    }
}
