package com.parkyfilms.core.designsystem.component

import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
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

/** Un talón que se arranca por la derecha: las muescas van arriba y abajo, a [tear] del final */
class TearShape(private val corner: Dp, private val notch: Dp, private val tear: Dp) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline = with(density) {
        val body = Path().apply { addRoundRect(RoundRect(Rect(Offset.Zero, size), CornerRadius(corner.toPx()))) }
        val x = if (layoutDirection == LayoutDirection.Ltr) size.width - tear.toPx() else tear.toPx()
        val holes = Path().apply { for (y in listOf(0f, size.height)) addOval(Rect(Offset(x, y), notch.toPx())) }
        Outline.Generic(Path().apply { op(body, holes, PathOperation.Difference) })
    }
}

/** La línea por donde se corta */
fun Modifier.perforation(color: Color, vertical: Boolean, inset: Dp = 10.dp): Modifier = drawBehind {
    val start = inset.toPx()
    drawLine(
        color,
        if (vertical) Offset(0f, start) else Offset(start, 0f),
        if (vertical) Offset(0f, size.height - start) else Offset(size.width - start, 0f),
        1.5.dp.toPx(),
        pathEffect = PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 4.dp.toPx())),
    )
}
