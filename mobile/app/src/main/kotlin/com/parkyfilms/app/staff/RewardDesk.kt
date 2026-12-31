package com.parkyfilms.app.staff

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.auth.Field
import com.parkyfilms.app.auth.FormFailure
import com.parkyfilms.app.common.CinemaClock
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.problems
import com.parkyfilms.app.common.rememberFormFocus
import com.parkyfilms.app.scan.CodeScanner
import com.parkyfilms.app.scan.Scan
import com.parkyfilms.app.scan.ScanViewModel
import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.network.neverSent
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import dagger.hilt.android.lifecycle.HiltViewModel
import java.io.IOException
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Qué se le dice a quien entrega recompensas */
sealed interface DeskResult {
    /** [reward]: `null` si ya no está en el catálogo */
    data class Deliver(val reward: String?) : DeskResult

    /** [reason]: lo que explica el servidor. [maybeOurs]: pudo ser un intento de este teléfono que se quedó sin respuesta */
    data class Used(val reason: String, val maybeOurs: Boolean = false) : DeskResult
    data class Refused(@StringRes val reason: Int) : DeskResult

    /** No salió del teléfono */
    data object NotSent : DeskResult

    /** Se cortó esperando la respuesta: pudo quedar registrada */
    data object Unsure : DeskResult
}

/** Marca como entregadas las recompensas. Solo se entrega con el sí del servidor, que lo da una vez por código */
@HiltViewModel
class RewardDeskViewModel @Inject constructor(private val api: ParkyApi, private val session: SessionStore, private val sent: SentCodes, private val clock: CinemaClock) : ScanViewModel() {
    private val shown = MutableStateFlow<DeskResult?>(null)
    val result = shown.asStateFlow()

    private var last = ""

    override fun read(text: String) = deliver(text)
    fun send() = deliver(mutable.value[CODE])
    fun again() = deliver(last)
    fun close() { shown.value = null }

    private fun deliver(text: String) {
        // Se escribe como suene: con espacios, guiones o en minúsculas
        val code = text.uppercase().filterNot { it.isWhitespace() || it == '-' }
        submit({ problems(CODE to UiText.Res(R.string.check_reward_code).takeIf { code.isEmpty() }) }) {
            last = code
            shown.value = null
            shown.value = if (REWARD.matches(code)) ask(code) else DeskResult.Refused(R.string.reward_fake)
            set(CODE, "")
            true
        }
    }

    private suspend fun ask(code: String): DeskResult {
        val tried = sent.sending(code, clock.now()) != null
        return try {
            DeskResult.Deliver(api.useReward(code).reward).also { sent.answered(code) }
        } catch (e: ApiException) {
            if (e.status >= 500) return DeskResult.Unsure
            if (!tried || e.code == "CODE_USED") sent.answered(code)
            when (e.code) {
                "CODE_USED" -> DeskResult.Used(e.message.orEmpty(), tried)
                "CODE_EXPIRED" -> DeskResult.Refused(R.string.reward_expired_desk)
                "CODE_NOT_FOUND", "INVALID_DATA" -> {
                    // A quien ya no es del personal también se le responde así
                    load { session.update(api.verify().user) }
                    DeskResult.Refused(R.string.reward_fake)
                }
                else -> throw e
            }
        } catch (e: IOException) {
            if (e.neverSent) DeskResult.NotSent.also { if (!tried) sent.answered(code) } else DeskResult.Unsure
        }
    }

    private companion object {
        /** Otro QR, como el de una entrada, ni se pregunta */
        val REWARD = Regex("[A-Z0-9]{6,50}")
    }
}

@Composable
fun RewardDesk(model: RewardDeskViewModel, scanner: CodeScanner) {
    val form by model.state.collectAsStateWithLifecycle()
    Text(stringResource(R.string.desk_help), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
    FormFailure(form.failure)
    ParkyButton(stringResource(R.string.scan_reward), { model.scan(scanner) }, Modifier.fillMaxWidth(), busy = form.busy, busyLabel = stringResource(R.string.working), icon = ParkyIcon.Scan)
    val focus = rememberFormFocus(form, ScanViewModel.CODE)
    model.Field(form, ScanViewModel.CODE, stringResource(R.string.reward_code), focus, help = stringResource(R.string.ticket_code_help), capitalization = KeyboardCapitalization.Characters, onDone = model::send)
    ParkyButton(stringResource(R.string.queue_deliver), model::send, Modifier.fillMaxWidth(), ButtonKind.Secondary, enabled = !form.busy)
}

@Composable
fun DeskResultPage(result: DeskResult, onClose: () -> Unit, onAgain: () -> Unit, onNext: () -> Unit) {
    val tone = when (result) {
        is DeskResult.Deliver -> Tone.Pass
        is DeskResult.Used -> Tone.Used
        is DeskResult.Refused -> Tone.Invalid
        DeskResult.NotSent, DeskResult.Unsure -> Tone.Unknown
    }
    val retry = tone == Tone.Unknown
    ResultPage(result, tone, if (retry) R.string.check_again else R.string.scan_next, if (retry) onAgain else onNext, if (retry) R.string.cancel else R.string.done, onClose) {
        Column(Modifier.semantics(mergeDescendants = true) { heading(); liveRegion = LiveRegionMode.Assertive }, Arrangement.spacedBy(8.dp)) {
            Text(
                stringResource(
                    when (result) {
                        is DeskResult.Deliver -> R.string.deliver_it
                        is DeskResult.Used -> R.string.already_used
                        is DeskResult.Refused -> R.string.not_valid
                        DeskResult.NotSent -> R.string.not_checked
                        DeskResult.Unsure -> R.string.not_sure
                    },
                ),
                style = MaterialTheme.typography.displayLarge,
            )
            when (result) {
                is DeskResult.Deliver -> Text(result.reward ?: stringResource(R.string.reward_unknown), style = MaterialTheme.typography.headlineLarge)
                is DeskResult.Used -> {
                    Text(result.reason, style = MaterialTheme.typography.titleLarge)
                    if (result.maybeOurs) Text(stringResource(R.string.maybe_ours_reward), style = MaterialTheme.typography.bodyLarge)
                }
                is DeskResult.Refused -> Text(stringResource(result.reason), style = MaterialTheme.typography.titleLarge)
                DeskResult.NotSent -> Text(stringResource(R.string.not_checked_reward), style = MaterialTheme.typography.titleLarge)
                DeskResult.Unsure -> Text(stringResource(R.string.not_sure_reward), style = MaterialTheme.typography.titleLarge)
            }
        }
    }
}
