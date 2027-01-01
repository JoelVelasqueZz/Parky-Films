package com.parkyfilms.core.designsystem.component

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.parkyfilms.core.designsystem.theme.ParkyTheme

/** La barra de las pantallas interiores. El título baja de línea si la letra es grande */
@Composable
fun ParkyTopBar(title: String, onBack: () -> Unit, backLabel: String, modifier: Modifier = Modifier, actions: @Composable RowScope.() -> Unit = {}) {
    Row(modifier.fillMaxWidth().windowInsetsPadding(WindowInsets.statusBars).heightIn(min = 60.dp).padding(start = 6.dp, end = 12.dp), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
        IconButton(onBack) { ParkyIcon(ParkyIcon.Back, label = backLabel) }
        Text(title, Modifier.weight(1f).semantics { heading() }, ParkyTheme.colors.title, style = MaterialTheme.typography.titleLarge)
        actions()
    }
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) =
    Text(text, modifier.semantics { heading() }, ParkyTheme.colors.title, style = MaterialTheme.typography.titleLarge)

/** El título de la película está siempre al lado, así que el póster no se anuncia */
@Composable
fun Poster(url: String?, modifier: Modifier = Modifier, shape: Shape = MaterialTheme.shapes.medium) {
    Box(modifier.aspectRatio(2f / 3f).clip(shape).background(MaterialTheme.colorScheme.surfaceContainerHigh)) {
        if (url != null) AsyncImage(url, null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
        else ParkyIcon(ParkyIcon.Billboard, Modifier.align(Alignment.Center).size(28.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** Una fila que lleva a otra pantalla */
@Composable
fun LinkRow(title: String, onClick: () -> Unit, modifier: Modifier = Modifier, icon: ParkyIcon? = null, text: String? = null, color: Color = Color.Unspecified) {
    Row(
        modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).heightIn(min = 56.dp).padding(horizontal = ParkyTheme.margin, vertical = 10.dp),
        Arrangement.spacedBy(16.dp),
        Alignment.CenterVertically,
    ) {
        icon?.let { ParkyIcon(it, Modifier.size(24.dp), tint = if (color == Color.Unspecified) MaterialTheme.colorScheme.primary else color) }
        Column(Modifier.weight(1f)) {
            Text(title, color = color, style = MaterialTheme.typography.titleMedium)
            text?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall) }
        }
        ParkyIcon(ParkyIcon.Next, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/**
 * Dos textos enfrentados: concepto y cantidad. Si no caben, el concepto baja de línea
 *
 * @param before lo que costaba, tachado
 */
@Composable
fun AmountRow(label: String, amount: String, modifier: Modifier = Modifier, strong: Boolean = false, gap: Dp = 16.dp, before: String? = null) {
    val style = if (strong) MaterialTheme.typography.titleMedium else MaterialTheme.typography.bodyMedium
    Row(modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.spacedBy(gap)) {
        Text(label, Modifier.weight(1f), if (strong) ParkyTheme.colors.title else MaterialTheme.colorScheme.onSurfaceVariant, style = style)
        Column(horizontalAlignment = Alignment.End) {
            before?.let { Text(it, Modifier.semantics { contentDescription = "Antes $it" }, color = MaterialTheme.colorScheme.onSurfaceVariant, textDecoration = TextDecoration.LineThrough, style = MaterialTheme.typography.bodySmall) }
            Text(amount, color = if (strong) ParkyTheme.colors.title else MaterialTheme.colorScheme.onSurface, style = style)
        }
    }
}
