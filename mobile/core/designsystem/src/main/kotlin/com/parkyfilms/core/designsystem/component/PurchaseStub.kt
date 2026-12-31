package com.parkyfilms.core.designsystem.component

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.parkyfilms.core.designsystem.theme.Brand
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle

private val Tear = 136.dp

/**
 * El talón de la compra: dice qué se está comprando, cuánto suma y cuánto tiempo queda, y es el botón
 * para seguir. Está en todas las pantallas de la compra, siempre abajo.
 *
 * @param printed lo elegido, que se imprime aquí al cambiar
 * @param time cuánto queda para pagar, ya escrito; `null` si no corre el tiempo
 * @param description la acción completa para quien usa un lector de pantalla
 */
@Composable
fun PurchaseStub(
    printed: String,
    detail: String,
    action: String,
    amount: String?,
    description: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    time: String? = null,
    enabled: Boolean = true,
    busy: Boolean = false,
) {
    // Con la letra muy grande los dos lados no caben juntos: el botón baja
    val stacked = LocalDensity.current.fontScale > 1.4f
    val active = enabled && !busy
    val container = if (enabled) Brand.Yellow else MaterialTheme.colorScheme.surfaceContainerHigh
    val content = if (enabled) Brand.Ink else MaterialTheme.colorScheme.onSurface
    val shape = if (stacked) MaterialTheme.shapes.large else TearShape(16.dp, 9.dp, Tear)
    val left = @Composable { side: Modifier ->
        Column(side.padding(horizontal = 18.dp, vertical = 12.dp), Arrangement.Center) {
            Printed(printed) { Text(it, color = content, style = dataStyle(24.sp), maxLines = 2, overflow = TextOverflow.Ellipsis) }
            Text(detail, color = content, style = MaterialTheme.typography.labelMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
            time?.let {
                Row(Modifier.padding(top = 4.dp), Arrangement.spacedBy(5.dp), Alignment.CenterVertically) {
                    ParkyIcon(ParkyIcon.Clock, Modifier.size(16.dp), tint = content)
                    Text(it, color = content, style = MaterialTheme.typography.labelMedium.copy(fontFeatureSettings = "tnum"))
                }
            }
        }
    }
    val right = @Composable { side: Modifier ->
        Box(side.padding(horizontal = 12.dp, vertical = 12.dp), Alignment.Center) {
            if (busy) CircularProgressIndicator(Modifier.size(26.dp), content, 3.dp)
            else Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(action, color = content, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
                amount?.let { Text(it, color = content, style = dataStyle(24.sp)) }
            }
        }
    }
    Box(
        modifier.fillMaxWidth().clip(shape).background(container)
            .clickable(active, role = Role.Button, onClick = onClick)
            .clearAndSetSemantics {
                contentDescription = description
                role = Role.Button
                if (active) onClick { onClick(); true } else disabled()
            },
    ) {
        if (stacked) Column {
            left(Modifier.fillMaxWidth())
            Box(Modifier.fillMaxWidth().perforation(content.copy(alpha = 0.55f), vertical = false))
            right(Modifier.fillMaxWidth())
        } else Row(Modifier.height(IntrinsicSize.Min).heightIn(min = 76.dp)) {
            left(Modifier.weight(1f).fillMaxHeight())
            right(Modifier.width(Tear).fillMaxHeight().perforation(content.copy(alpha = 0.55f), vertical = true, inset = 14.dp))
        }
    }
}

/** Cae como el papel de una impresora */
@Composable
private fun Printed(text: String, content: @Composable (String) -> Unit) {
    if (ParkyTheme.reduceMotion) return content(text)
    AnimatedContent(
        text,
        transitionSpec = {
            (slideInVertically(tween(180, easing = ParkyTheme.easing)) { -it / 2 } + fadeIn(tween(180))) togetherWith fadeOut(tween(90)) using SizeTransform(clip = true)
        },
        label = "impreso",
    ) { content(it) }
}
