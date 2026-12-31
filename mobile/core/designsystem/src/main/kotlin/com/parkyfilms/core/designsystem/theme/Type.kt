package com.parkyfilms.core.designsystem.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.sp
import com.parkyfilms.core.designsystem.R

/** Archivo es variable: el ancho cambia la voz sin añadir otra familia */
@OptIn(ExperimentalTextApi::class)
private fun archivo(width: Float, vararg weights: Int) = FontFamily(
    weights.map {
        Font(
            R.font.archivo,
            weight = FontWeight(it),
            variationSettings = FontVariation.Settings(FontVariation.width(width), FontVariation.weight(it)),
        )
    },
)

private val Text = archivo(100f, 420, 500, 650)
private val Wide = archivo(116f, 720)
private val Condensed = archivo(80f, 600, 760)

private fun wide(size: TextUnit, line: TextUnit) =
    TextStyle(fontFamily = Wide, fontWeight = FontWeight(720), fontSize = size, lineHeight = line, letterSpacing = (-0.2).sp, lineBreak = LineBreak.Heading)

private fun text(size: TextUnit, line: TextUnit, weight: Int = 420) =
    TextStyle(fontFamily = Text, fontWeight = FontWeight(weight), fontSize = size, lineHeight = line)

val ParkyTypography = Typography(
    displayLarge = wide(40.sp, 42.sp), displayMedium = wide(34.sp, 37.sp), displaySmall = wide(30.sp, 33.sp),
    headlineLarge = wide(30.sp, 33.sp), headlineMedium = wide(26.sp, 30.sp), headlineSmall = wide(22.sp, 26.sp),
    titleLarge = wide(20.sp, 25.sp), titleMedium = text(17.sp, 22.sp, 650), titleSmall = text(15.sp, 20.sp, 650),
    bodyLarge = text(16.sp, 24.sp), bodyMedium = text(15.sp, 21.sp), bodySmall = text(14.sp, 19.sp),
    labelLarge = text(16.sp, 20.sp, 650), labelMedium = text(14.sp, 18.sp, 500), labelSmall = text(13.sp, 16.sp, 500),
)

/** Horas, asientos, filas y totales: lo que se lee de un vistazo. Con cifras de ancho fijo */
fun dataStyle(size: TextUnit, weight: Int = 760) = TextStyle(
    fontFamily = Condensed,
    fontWeight = FontWeight(weight),
    fontSize = size,
    lineHeight = size * 1.1f,
    fontFeatureSettings = "tnum",
)
