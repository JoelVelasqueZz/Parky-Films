package com.parkyfilms.app.common

import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.core.data.network.Failure
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Un texto de la app o uno que ya vino escrito del servidor */
sealed interface UiText {
    data class Res(@StringRes val id: Int, val args: List<Any>) : UiText {
        constructor(@StringRes id: Int, vararg args: Any) : this(id, args.toList())
    }
    data class Plain(val text: String) : UiText
}

@Composable
fun UiText.resolve(): String = when (this) {
    is UiText.Res -> stringResource(id, *args.toTypedArray())
    is UiText.Plain -> text
}

fun Failure.toUiText(): UiText = when (this) {
    Failure.Offline -> UiText.Res(R.string.error_offline)
    Failure.Server -> UiText.Res(R.string.error_server)
    is Failure.Rejected -> UiText.Plain(message)
}

data class FormState(
    val values: Map<String, String> = emptyMap(),
    val errors: Map<String, UiText> = emptyMap(),
    /** Lo que no es de un campo en particular */
    val failure: UiText? = null,
    val busy: Boolean = false,
    val done: Boolean = false,
    /** Cuántas veces se intentó: cada vez, el foco vuelve al primer error */
    val attempt: Int = 0,
) {
    operator fun get(field: String): String = values[field].orEmpty()
}

/** Lo común a todos los formularios: escribir, comprobar, enviar una sola vez y repartir los errores */
abstract class FormViewModel(initial: Map<String, String> = emptyMap()) : ViewModel() {
    protected val mutable = MutableStateFlow(FormState(initial))
    val state: StateFlow<FormState> = mutable.asStateFlow()
    private var job: Job? = null

    fun set(field: String, value: String) = mutable.update { it.copy(values = it.values + (field to value), errors = it.errors - field, failure = null, done = false) }

    /** @param check los campos que no se pueden enviar, con su motivo */
    protected fun submit(check: (FormState) -> Map<String, UiText>, action: suspend (FormState) -> Boolean) {
        if (job?.isActive == true) return
        val form = mutable.value
        val errors = check(form)
        if (errors.isNotEmpty()) {
            mutable.update { it.copy(errors = errors, failure = null, attempt = it.attempt + 1) }
            return
        }
        mutable.update { it.copy(busy = true, errors = emptyMap(), failure = null) }
        job = viewModelScope.launch {
            val result = load { action(form) }
            mutable.update {
                when (result) {
                    is Load.Ready -> it.copy(busy = false, done = result.value)
                    is Load.Failed -> it.copy(busy = false, attempt = it.attempt + 1).with(result.failure)
                    Load.Loading -> it
                }
            }
        }
    }

    /** El campo del que habla un error que el servidor no asocia a ninguno */
    protected open fun fieldOf(code: String?): String? = null

    /** Los errores de campos que la pantalla no tiene se muestran arriba */
    private fun FormState.with(failure: Failure): FormState {
        val rejected = failure as? Failure.Rejected
        val fields = rejected?.fields.orEmpty().filterKeys { it in values }.ifEmpty { fieldOf(rejected?.code)?.let { mapOf(it to rejected!!.message) }.orEmpty() }
        return if (fields.isEmpty()) copy(failure = failure.toUiText()) else copy(errors = fields.mapValues { UiText.Plain(it.value) })
    }
}

/** Un punto de foco por campo. Tras un intento fallido, lleva al primero con error */
@Composable
fun rememberFormFocus(state: FormState, vararg fields: String): Map<String, FocusRequester> {
    val focus = remember { fields.associateWith { FocusRequester() } }
    LaunchedEffect(state.attempt) {
        if (state.attempt > 0) fields.firstOrNull { it in state.errors }?.let { focus.getValue(it).requestFocus() }
    }
    return focus
}
