package com.parkyfilms.core.designsystem.component

import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.parkyfilms.core.designsystem.theme.Brand
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle

enum class StubKind { Normal, Highlight, Few, SoldOut }

private val StubShape = TicketShape(corner = 8.dp, notch = 5.dp)

/** Un horario. [description] es lo que oye quien usa un lector de pantalla */
@Composable
fun ShowtimeStub(time: String, detail: String, description: String, onClick: () -> Unit, modifier: Modifier = Modifier, kind: StubKind = StubKind.Normal) {
    val colors = ParkyTheme.colors
    val scheme = MaterialTheme.colorScheme
    val (container, content) = when (kind) {
        StubKind.Normal -> colors.stub to colors.onStub
        StubKind.Highlight -> Brand.Yellow to Brand.Ink
        StubKind.Few -> colors.fewStub to colors.onFewStub
        StubKind.SoldOut -> Color.Transparent to scheme.onSurfaceVariant
    }
    Column(
        modifier
            .clip(StubShape)
            .background(container)
            .then(if (kind == StubKind.SoldOut) Modifier.border(1.dp, scheme.outlineVariant, StubShape) else Modifier.clickable(role = Role.Button, onClick = onClick))
            .semantics(mergeDescendants = true) { contentDescription = description; if (kind == StubKind.SoldOut) disabled() }
            .defaultMinSize(minWidth = 76.dp, minHeight = 52.dp)
            .padding(horizontal = 14.dp, vertical = 6.dp),
        Arrangement.Center,
        Alignment.CenterHorizontally,
    ) {
        Text(time, color = content, style = dataStyle(20.sp))
        Text(detail, color = content, style = MaterialTheme.typography.labelSmall)
    }
}
