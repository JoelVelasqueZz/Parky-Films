package com.parkyfilms.app.common

import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.parkyfilms.app.R
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.toFailure
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import kotlinx.coroutines.CancellationException

/** Algo que se pide y puede tardar o fallar */
sealed interface Load<out T> {
    data object Loading : Load<Nothing>
    data class Ready<T>(val value: T) : Load<T>
    data class Failed(val failure: Failure) : Load<Nothing>
}

val <T> Load<T>.value: T? get() = (this as? Load.Ready)?.value

/** El resultado de [block], o el fallo que se le puede contar a la persona */
suspend fun <T> load(block: suspend () -> T): Load<T> = try {
    Load.Ready(block())
} catch (e: CancellationException) {
    throw e
} catch (e: Exception) {
    Load.Failed(e.toFailure())
}

@Composable
fun Failure.text(): String = when (this) {
    Failure.Offline -> stringResource(R.string.error_offline)
    Failure.Server -> stringResource(R.string.error_server)
    is Failure.Rejected -> message
}

/** Ocupa la pantalla cuando no se pudo cargar nada */
@Composable
fun FailureState(failure: Failure, onRetry: () -> Unit, modifier: Modifier = Modifier) = MessageState(
    icon = if (failure == Failure.Offline) ParkyIcon.Offline else ParkyIcon.Warning,
    title = stringResource(if (failure == Failure.Offline) R.string.error_offline_title else R.string.error_title),
    text = failure.text(),
    modifier = modifier,
) {
    ParkyButton(stringResource(R.string.retry), onRetry, Modifier.padding(top = 8.dp))
}
