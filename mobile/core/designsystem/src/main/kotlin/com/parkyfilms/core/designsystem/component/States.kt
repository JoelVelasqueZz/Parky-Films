package com.parkyfilms.core.designsystem.component

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.parkyfilms.core.designsystem.theme.ParkyTheme

enum class NoticeKind(val icon: ParkyIcon) { Info(ParkyIcon.Info), Attention(ParkyIcon.Warning), Error(ParkyIcon.Warning), Offline(ParkyIcon.Offline) }

/** Un aviso dentro de la pantalla. Siempre con ícono y texto: el color solo acompaña */
@Composable
fun Notice(text: String, modifier: Modifier = Modifier, kind: NoticeKind = NoticeKind.Info, title: String? = null, action: (@Composable () -> Unit)? = null) {
    val scheme = MaterialTheme.colorScheme
    val (container, content) = when (kind) {
        NoticeKind.Error -> scheme.errorContainer to scheme.onErrorContainer
        NoticeKind.Attention, NoticeKind.Offline -> ParkyTheme.colors.fewStub to ParkyTheme.colors.onFewStub
        NoticeKind.Info -> scheme.surfaceContainer to scheme.onSurface
    }
    Surface(modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite }, MaterialTheme.shapes.small, container, content) {
        Row(Modifier.padding(14.dp), Arrangement.spacedBy(12.dp)) {
            ParkyIcon(kind.icon, Modifier.size(22.dp))
            Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
                title?.let { Text(it, style = MaterialTheme.typography.titleSmall) }
                Text(text, style = MaterialTheme.typography.bodyMedium)
                action?.invoke()
            }
        }
    }
}

/** Lo que ocupa la pantalla cuando no hay nada que mostrar: qué pasa y cómo seguir */
@Composable
fun MessageState(icon: ParkyIcon, title: String, text: String, modifier: Modifier = Modifier, actions: @Composable () -> Unit = {}) {
    Column(
        modifier.fillMaxWidth().padding(horizontal = 32.dp, vertical = 48.dp),
        Arrangement.spacedBy(12.dp),
        Alignment.CenterHorizontally,
    ) {
        Box(Modifier.size(72.dp).background(ParkyTheme.colors.stub, TicketShape(16.dp, 8.dp)), Alignment.Center) {
            ParkyIcon(icon, Modifier.size(32.dp), tint = ParkyTheme.colors.onStub)
        }
        Text(title, Modifier.padding(top = 8.dp).semantics { heading() }, ParkyTheme.colors.title, style = MaterialTheme.typography.headlineSmall, textAlign = TextAlign.Center)
        Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center)
        actions()
    }
}

/** Reserva el sitio de lo que está por llegar */
@Composable
fun Skeleton(modifier: Modifier = Modifier, shape: Shape = RoundedCornerShape(10.dp)) {
    val color = MaterialTheme.colorScheme.surfaceContainerHigh
    if (ParkyTheme.reduceMotion) return Box(modifier.clip(shape).background(color))
    val alpha by rememberInfiniteTransition(label = "carga").animateFloat(1f, 0.45f, infiniteRepeatable(tween(900), RepeatMode.Reverse), label = "carga")
    Box(modifier.clip(shape).drawBehind { drawRect(color, alpha = alpha) })
}

/** Agrupa esqueletos en un solo anuncio para lectores de pantalla */
fun Modifier.loadingRegion(label: String): Modifier = clearAndSetSemantics { contentDescription = label; liveRegion = LiveRegionMode.Polite }
