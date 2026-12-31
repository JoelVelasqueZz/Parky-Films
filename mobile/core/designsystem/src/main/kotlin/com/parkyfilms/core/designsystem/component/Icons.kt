package com.parkyfilms.core.designsystem.component

import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

private const val HEART = "M12 20.300C7.500 16.700 3.500 13.300 3.500 9a4.500 4.500 0 0 1 8.500-2a4.500 4.500 0 0 1 8.500 2c0 4.300-4 7.700-8.500 11.300z"
private const val STAR = "M12 3.500l2.600 5.400l5.900.8l-4.300 4.100l1.100 5.900l-5.300-2.900l-5.300 2.900l1.100-5.900l-4.300-4.100l5.900-.8z"

/** Íconos de trazo, dibujados para la app en una cuadrícula de 24 */
enum class ParkyIcon(private val path: String, private val filled: Boolean = false) {
    Billboard("M5 4h14v16H5z M9 4v16 M15 4v16 M5 9.3h4 M5 14.7h4 M15 9.3h4 M15 14.7h4"),
    Snacks("M6 10h12l-1.5 10.5h-9z M10.2 10l.6 10.5 M13.8 10l-.6 10.5 M6 10a2.6 2.6 0 0 1 1.4-4.4a3 3 0 0 1 4.6-1.8a3 3 0 0 1 4.6 1.8A2.6 2.6 0 0 1 18 10"),
    Person("M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8z M4.5 20.5a7.5 7.5 0 0 1 15 0"),
    Back("M15 5l-7 7l7 7"),
    Next("M9 5l7 7l-7 7"),
    Down("M5 9l7 7l7-7"),
    Close("M6 6l12 12 M18 6L6 18"),
    Search("M11 18a7 7 0 1 0 0-14a7 7 0 0 0 0 14z M16.2 16.2l4.3 4.3"),
    Check("M5 12.5l4.5 4.5L19 7.5"),
    Plus("M12 5v14 M5 12h14"),
    Minus("M5 12h14"),
    Warning("M12 4L2.8 19.5h18.4z M12 10v4.3 M12 17v.1"),
    Info("M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18z M12 11v5.5 M12 7.6v.1"),
    Clock("M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18z M12 7v5.2l3.3 2"),
    Bell("M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.8h-15z M10 21h4"),
    Play("M8 5.5v13l10.5-6.5z"),
    Copy("M9 9h11v11H9z M15 9V4H4v11h5"),
    Eye("M2.5 12S6 5.5 12 5.5S21.5 12 21.5 12S18 18.5 12 18.5S2.5 12 2.5 12z M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6z"),
    EyeOff("M2.5 12S6 5.5 12 5.5S21.5 12 21.5 12S18 18.5 12 18.5S2.5 12 2.5 12z M4 4l16 16"),
    Offline("M7 18.5h10a4 4 0 0 0 .7-7.9A6 6 0 0 0 6.300 9.600A4.500 4.500 0 0 0 7 18.500z M4 4l16 16"),
    Ticket("M3.500 6.500h17v3.700a1.800 1.800 0 0 0 0 3.600v3.700h-17v-3.700a1.800 1.800 0 0 0 0-3.600z M14.500 6.500v2 M14.500 11v2 M14.500 15.500v2"),
    Receipt("M6 3.500h12v17l-3-2l-3 2l-3-2l-3 2z M9 8.500h6 M9 12.500h6"),
    Trash("M5 7h14 M9.500 7V4.500h5V7 M7 7l1 13h8l1-13"),
    Lock("M6 11h12v9.500H6z M8.500 11V8a3.500 3.500 0 0 1 7 0v3"),
    Help("M12 21a9 9 0 1 0 0-18a9 9 0 0 0 0 18z M9.500 9.700a2.500 2.500 0 1 1 3.500 2.300c-.7.4-1 .9-1 1.700 M12 16.700v.1"),
    Mail("M3.500 5.500h17v13h-17z M4 6.500l8 6.500l8-6.500"),
    Document("M6 3.500h8l4 4v13H6z M9 12h6 M9 16h6"),
    Exit("M14 4.500H5v15h9 M10 12h10 M16.500 8.500L20 12l-3.500 3.500"),
    Badge("M5 3.500h14v17H5z M12 13a2.500 2.500 0 1 0 0-5a2.500 2.500 0 0 0 0 5z M8 17.500a4.200 4.200 0 0 1 8 0"),
    Scan("M4 8V4h4 M16 4h4v4 M20 16v4h-4 M8 20H4v-4 M4 12h16"),
    Gift("M4 9.500h16v4H4z M5.500 13.500h13v7h-13z M12 9.500v11 M12 9.500c-1-3.500-5.500-5.500-5.500-2.500c0 1.900 3 2.500 5.500 2.500c2.500 0 5.500-.6 5.500-2.500c0-3-4.500-1-5.500 2.500"),
    Sliders("M4 8h9 M18 8h2 M15.500 10.500a2.500 2.500 0 1 0 0-5a2.500 2.500 0 0 0 0 5z M4 16h2 M11 16h9 M8.500 18.500a2.500 2.500 0 1 0 0-5a2.500 2.500 0 0 0 0 5z"),
    Heart(HEART),
    HeartFull(HEART, filled = true),
    Star(STAR),
    StarFull(STAR, filled = true),
    ThumbUp("M7.500 10.500v9.500H4v-9.500z M7.500 11l3.800-7.500c1.700 0 2.700 1.200 2.400 2.900l-.6 3.100h4.700c1.400 0 2.300 1.200 1.900 2.500l-1.900 6.400c-.3 1-1.100 1.600-2.100 1.600H7.500"),
    ThumbDown("M7.500 13.500V4H4v9.500z M7.500 13l3.800 7.500c1.700 0 2.700-1.200 2.400-2.900l-.6-3.100h4.700c1.400 0 2.300-1.200 1.900-2.500l-1.900-6.400C17.500 4.600 16.700 4 15.700 4H7.500"),
    Card("M3 6h18v12.500H3z M3 10.300h18 M6.500 15h3"),
    ;

    val image: ImageVector by lazy {
        ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f).addPath(
            pathData = addPathNodes(path),
            fill = if (filled) SolidColor(Color.Black) else null,
            stroke = SolidColor(Color.Black),
            strokeLineWidth = 1.8f,
            strokeLineCap = StrokeCap.Round,
            strokeLineJoin = StrokeJoin.Round,
        ).build()
    }
}

/** Sin [label] es un adorno: el texto de al lado ya lo dice */
@Composable
fun ParkyIcon(icon: ParkyIcon, modifier: Modifier = Modifier, label: String? = null, tint: Color = LocalContentColor.current) =
    Icon(icon.image, label, modifier, tint)
