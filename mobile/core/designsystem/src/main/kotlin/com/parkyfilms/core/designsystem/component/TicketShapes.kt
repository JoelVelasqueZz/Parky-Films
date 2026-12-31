package com.parkyfilms.core.designsystem.component

import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp

/**
 * Un rectángulo redondeado con una muesca a cada lado, como la entrada del logo. La muesca
 * significa «esto se corta y se entrega»: solo la llevan los talones y la entrada.
 *
 * @param notchTop a qué distancia de arriba van las muescas; sin ella, al medio
 */
class TicketShape(
    private val corner: Dp = 10.dp,
    private val notch: Dp = 5.dp,
    private val notchTop: (Density.(Size) -> Float)? = null,
) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline = with(density) {
        val body = Path().apply { addRoundRect(RoundRect(Rect(Offset.Zero, size), CornerRadius(corner.toPx()))) }
        val y = notchTop?.invoke(this, size) ?: (size.height / 2)
        val holes = Path().apply {
            for (x in listOf(0f, size.width)) addOval(Rect(Offset(x, y), notch.toPx()))
        }
        Outline.Generic(Path().apply { op(body, holes, PathOperation.Difference) })
    }
}
