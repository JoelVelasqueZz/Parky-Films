package com.parkyfilms.core.designsystem.component

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

enum class ButtonKind { Primary, Secondary, Danger }

/** Mientras trabaja conserva su ancho y no admite otro toque. [busyLabel] lo anuncia */
@Composable
fun ParkyButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    kind: ButtonKind = ButtonKind.Primary,
    enabled: Boolean = true,
    busy: Boolean = false,
    busyLabel: String = "",
    icon: ParkyIcon? = null,
) {
    val scheme = MaterialTheme.colorScheme
    val colors = when (kind) {
        ButtonKind.Primary -> ButtonDefaults.buttonColors(disabledContainerColor = scheme.surfaceContainerHigh, disabledContentColor = scheme.onSurfaceVariant)
        ButtonKind.Secondary -> ButtonDefaults.outlinedButtonColors(contentColor = scheme.primary, disabledContentColor = scheme.onSurfaceVariant)
        ButtonKind.Danger -> ButtonDefaults.outlinedButtonColors(contentColor = scheme.error, disabledContentColor = scheme.onSurfaceVariant)
    }
    Button(
        onClick = { if (!busy) onClick() },
        modifier = modifier.heightIn(min = 52.dp).semantics { if (busy) stateDescription = busyLabel },
        enabled = enabled,
        shape = MaterialTheme.shapes.small,
        colors = colors,
        elevation = null,
        border = if (kind == ButtonKind.Primary) null else BorderStroke(1.5.dp, if (kind == ButtonKind.Danger) scheme.error else scheme.outline),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 12.dp),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Row(Modifier.alpha(if (busy) 0f else 1f), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                icon?.let { ParkyIcon(it, Modifier.size(20.dp)) }
                Text(text, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
            }
            if (busy) CircularProgressIndicator(Modifier.size(22.dp), LocalContentColor.current, 2.5.dp)
        }
    }
}

@Composable
fun ParkyTextButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    TextButton(onClick, modifier.heightIn(min = 48.dp), enabled, shape = MaterialTheme.shapes.small) {
        Text(text, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
    }
}

/** El texto de ayuda se cambia por el error, y el lector de pantalla lo anuncia */
@Composable
fun ParkyField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    error: String? = null,
    help: String? = null,
    keyboard: KeyboardType = KeyboardType.Text,
    capitalization: KeyboardCapitalization = KeyboardCapitalization.None,
    imeAction: ImeAction = ImeAction.Next,
    onDone: (() -> Unit)? = null,
    enabled: Boolean = true,
    singleLine: Boolean = true,
    minLines: Int = 1,
    transformation: VisualTransformation = VisualTransformation.None,
    trailing: (@Composable () -> Unit)? = null,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = modifier.semantics { if (error != null) error(error) },
        enabled = enabled,
        label = { Text(label) },
        textStyle = MaterialTheme.typography.bodyLarge,
        isError = error != null,
        supportingText = (error ?: help)?.let {
            { Text(it, Modifier.semantics { if (error != null) liveRegion = LiveRegionMode.Polite }, style = MaterialTheme.typography.bodySmall) }
        },
        trailingIcon = trailing,
        visualTransformation = transformation,
        keyboardOptions = KeyboardOptions(
            capitalization = capitalization,
            autoCorrectEnabled = keyboard == KeyboardType.Text && !singleLine,
            keyboardType = keyboard,
            imeAction = imeAction,
        ),
        keyboardActions = if (onDone == null) KeyboardActions.Default else KeyboardActions(onDone = { onDone() }),
        singleLine = singleLine,
        minLines = minLines,
        shape = MaterialTheme.shapes.small,
    )
}

@Composable
fun PasswordField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    showLabel: String,
    hideLabel: String,
    modifier: Modifier = Modifier,
    error: String? = null,
    help: String? = null,
    imeAction: ImeAction = ImeAction.Next,
    onDone: (() -> Unit)? = null,
) {
    var visible by rememberSaveable { mutableStateOf(false) }
    ParkyField(
        value, onValueChange, label, modifier, error, help, KeyboardType.Password, imeAction = imeAction, onDone = onDone,
        transformation = if (visible) VisualTransformation.None else PasswordVisualTransformation(),
        trailing = {
            IconButton({ visible = !visible }) {
                ParkyIcon(if (visible) ParkyIcon.EyeOff else ParkyIcon.Eye, label = if (visible) hideLabel else showLabel)
            }
        },
    )
}

/** Una opción entre varias. La elegida se rellena con el color de acción: se distingue también sin ver el color */
@Composable
fun ParkyChip(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) = FilterChip(
    selected, onClick, { Text(text) }, modifier.heightIn(min = 48.dp),
    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = MaterialTheme.colorScheme.primary, selectedLabelColor = MaterialTheme.colorScheme.onPrimary),
)
