package com.parkyfilms.app.booking

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.isSpecified
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerInputChange
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.parkyfilms.app.R
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.theme.Brand
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.Seat
import com.parkyfilms.core.model.money

private const val MAX_ZOOM = 2f
private const val CLOSE_ZOOM = 1.6f
private val Letter = 18.dp
private val Aisle = 10.dp
private val Gap = 5.dp

private enum class SeatLook { Free, Vip, Taken, Mine }

/** La sala vista desde arriba. Se acerca con dos dedos o con el botón, y entonces cada asiento mide 48 dp */
@Composable
fun SeatMap(rows: List<SeatRow>, columns: Int, chosen: Set<Int>, onToggle: (Seat) -> Unit, modifier: Modifier = Modifier) {
    var zoom by rememberSaveable { mutableFloatStateOf(1f) }
    val side = rememberScrollState()
    // Pasillos tras el tercer asiento y antes de los dos últimos, como en una sala de verdad
    val aisles = if (columns >= 8) setOf(3, columns - 2) else emptySet()
    BoxWithConstraints(modifier.fillMaxWidth()) {
        val fixed = Letter * 2 + Aisle * aisles.size + Gap * columns
        val seat = ((maxWidth - ParkyTheme.margin - fixed) / columns).coerceIn(20.dp, 48.dp - Gap) * zoom
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
            Column(
                Modifier.twoFingers { change, move, center ->
                    val before = zoom
                    zoom = (zoom * change).coerceIn(1f, MAX_ZOOM)
                    // Lo que está entre los dedos se queda entre los dedos
                    side.dispatchRawDelta((side.value + center) * (zoom / before - 1) - move)
                }.horizontalScroll(side).padding(horizontal = ParkyTheme.margin / 2),
                Arrangement.spacedBy(Gap),
                Alignment.CenterHorizontally,
            ) {
                Screen(Modifier.width(seat * columns + fixed - Letter * 2))
                for (row in rows) Row(Modifier.semantics(mergeDescendants = false) {}, verticalAlignment = Alignment.CenterVertically) {
                    RowLetter(row.letter)
                    for (number in 1..columns) {
                        val found = row.seats.find { it.number == number }
                        if (found == null) Spacer(Modifier.width(seat + Gap)) else SeatButton(found, found.id in chosen, seat) { onToggle(found) }
                        if (number in aisles) Spacer(Modifier.width(Aisle))
                    }
                    RowLetter(row.letter)
                }
            }
            ParkyTextButton(stringResource(if (zoom > 1f) R.string.zoom_out else R.string.zoom_in), { zoom = if (zoom > 1f) 1f else CLOSE_ZOOM }, Modifier.padding(top = Gap))
            Legend()
        }
    }
}

/** Antes que los asientos y el desplazamiento: si no, se quedan con el gesto y nunca llega a acercar */
private fun Modifier.twoFingers(onMove: (zoom: Float, move: Float, center: Float) -> Unit) = pointerInput(Unit) {
    awaitEachGesture {
        do {
            val event = awaitPointerEvent(PointerEventPass.Initial)
            if (event.changes.count { it.pressed } > 1) {
                // No hay centro si los dos dedos acaban de tocar a la vez
                event.calculateCentroid().takeIf { it.isSpecified }?.let { onMove(event.calculateZoom(), event.calculatePan().x, it.x) }
                event.changes.forEach(PointerInputChange::consume)
            }
        } while (event.changes.any { it.pressed })
    }
}

@Composable
private fun RowLetter(letter: String) {
    val size = with(LocalDensity.current) { 14.dp.toSp() }
    Box(Modifier.width(Letter).clearAndSetSemantics {}, Alignment.Center) { Text(letter, color = MaterialTheme.colorScheme.onSurfaceVariant, style = dataStyle(size)) }
}

@Composable
private fun SeatButton(seat: Seat, mine: Boolean, size: Dp, onToggle: () -> Unit) {
    val look = when { mine -> SeatLook.Mine; !seat.available -> SeatLook.Taken; seat.vip -> SeatLook.Vip; else -> SeatLook.Free }
    val state = when (look) {
        SeatLook.Mine -> stringResource(R.string.seat_mine)
        SeatLook.Taken -> stringResource(if (seat.disabled) R.string.seat_disabled else R.string.seat_taken)
        else -> stringResource(R.string.seat_free)
    }
    val label = stringResource(if (seat.vip) R.string.seat_label_vip else R.string.seat_label, seat.row, seat.number, money(seat.price), state)
    Box(
        Modifier
            .toggleable(mine, enabled = seat.available || mine, role = Role.Checkbox) { onToggle() }
            .clearAndSetSemantics { contentDescription = label; if (look == SeatLook.Taken) disabled() }
            .padding(horizontal = Gap / 2)
            .size(size)
            .seat(look),
        Alignment.Center,
    ) {
        // El número acompaña al tamaño del asiento, no al de la letra: el lector de pantalla y la lista de abajo lo dicen completo
        val text = with(LocalDensity.current) { (size * 0.46f).toSp() }
        if (look != SeatLook.Taken) Text("${seat.number}", color = if (mine) Brand.Ink else Color.White, style = dataStyle(text))
    }
}

/** Respaldo más redondo que el asiento, como una butaca */
@Composable
private fun Modifier.seat(look: SeatLook): Modifier {
    val scheme = MaterialTheme.colorScheme
    val shape = RoundedCornerShape(topStartPercent = 34, topEndPercent = 34, bottomStartPercent = 18, bottomEndPercent = 18)
    return when (look) {
        SeatLook.Mine -> clip(shape).background(Brand.Yellow)
        SeatLook.Vip -> clip(shape).background(scheme.surfaceContainer).border(1.5.dp, Brand.Yellow, shape)
        SeatLook.Free -> clip(shape).background(scheme.surfaceContainer).border(1.dp, scheme.outline.copy(alpha = 0.75f), shape)
        SeatLook.Taken -> drawBehind {
            val line = 1.dp.toPx()
            drawRoundRect(
                scheme.outlineVariant, Offset(line, line), Size(size.width - 2 * line, size.height - 2 * line), CornerRadius(size.width * 0.24f),
                Stroke(line, pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 3.dp.toPx()))),
            )
        }
    }
}

/** La pantalla, curva y con su luz cayendo sobre la primera fila */
@Composable
private fun Screen(modifier: Modifier) {
    Box(modifier.height(54.dp).clearAndSetSemantics {}, Alignment.Center) {
        Canvas(Modifier.fillMaxWidth().height(54.dp)) {
            val top = 4.dp.toPx()
            val side = 34.dp.toPx()
            val curve = Path().apply { moveTo(0f, side); quadraticTo(size.width / 2, top - side / 2, size.width, side) }
            val light = Path().apply { addPath(curve); lineTo(size.width * 0.94f, size.height); lineTo(size.width * 0.06f, size.height); close() }
            drawPath(light, Brush.verticalGradient(listOf(Color.White.copy(alpha = 0.16f), Color.Transparent), top, size.height))
            drawPath(curve, Color.White, style = Stroke(3.dp.toPx(), cap = StrokeCap.Round))
        }
        Text(stringResource(R.string.screen), Modifier.padding(top = 14.dp), MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelMedium)
    }
}

@Composable
private fun Legend() {
    FlowRow(Modifier.padding(horizontal = ParkyTheme.margin), Arrangement.spacedBy(16.dp, Alignment.CenterHorizontally), Arrangement.spacedBy(6.dp)) {
        for ((look, name) in listOf(SeatLook.Free to R.string.legend_free, SeatLook.Vip to R.string.legend_vip, SeatLook.Taken to R.string.legend_taken, SeatLook.Mine to R.string.legend_mine)) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(18.dp).seat(look))
                Text(stringResource(name), style = MaterialTheme.typography.labelMedium)
            }
        }
    }
}
