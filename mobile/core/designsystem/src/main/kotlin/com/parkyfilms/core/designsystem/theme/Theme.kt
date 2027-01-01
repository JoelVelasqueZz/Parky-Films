package com.parkyfilms.core.designsystem.theme

import android.app.Activity
import android.provider.Settings
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat

/** Los colores de la marca. No cambian con el modo oscuro */
object Brand {
    val Green = Color(0xFF0B5C3F)
    val Yellow = Color(0xFFFFD23F)
    val Ink = Color(0xFF10261D)
    val Night = Color(0xFF05130C)

    /** El talón sin imprimir */
    val Paper = Color(0xFFE4EAE3)
}

/** Lo que Material no tiene: talones y apoyo */
@Immutable
data class ParkyColors(
    val stub: Color,
    val onStub: Color,
    val fewStub: Color,
    val onFewStub: Color,
    /** Títulos: en oscuro, más claros que el texto */
    val title: Color,
)

private val LightExtra = ParkyColors(
    stub = Color(0xFFDCEFE4), onStub = Color(0xFF0B3D2A),
    fewStub = Color(0xFFFFF3C9), onFewStub = Color(0xFF5C4300),
    title = Brand.Ink,
)
private val DarkExtra = ParkyColors(
    stub = Color(0xFF234234), onStub = Color.White,
    fewStub = Color(0xFF4A3C0C), onFewStub = Color(0xFFFFE68F),
    title = Color.White,
)

private val Light = lightColorScheme(
    primary = Brand.Green, onPrimary = Color.White,
    primaryContainer = Color(0xFFDCEFE4), onPrimaryContainer = Color(0xFF0B3D2A),
    secondary = Brand.Green, onSecondary = Color.White,
    secondaryContainer = Color(0xFFDCEFE4), onSecondaryContainer = Color(0xFF0B3D2A),
    tertiary = Brand.Yellow, onTertiary = Brand.Ink,
    background = Color.White, onBackground = Brand.Ink,
    surface = Color.White, onSurface = Brand.Ink,
    surfaceVariant = Color(0xFFF1F4F0), onSurfaceVariant = Color(0xFF56665E),
    surfaceContainerLowest = Color.White, surfaceContainerLow = Color(0xFFF1F4F0),
    surfaceContainer = Color(0xFFF1F4F0), surfaceContainerHigh = Color(0xFFE4EAE3), surfaceContainerHighest = Color(0xFFE4EAE3),
    outline = Color(0xFF7A8A82), outlineVariant = Color(0xFFDBDFDD),
    error = Color(0xFFB3261E), onError = Color.White,
    errorContainer = Color(0xFFFBE9E7), onErrorContainer = Color(0xFF8C1D18),
)

private val Dark = darkColorScheme(
    primary = Brand.Yellow, onPrimary = Brand.Ink,
    primaryContainer = Color(0xFF234234), onPrimaryContainer = Color.White,
    secondary = Brand.Yellow, onSecondary = Brand.Ink,
    secondaryContainer = Color(0xFF234234), onSecondaryContainer = Color.White,
    tertiary = Brand.Yellow, onTertiary = Brand.Ink,
    background = Brand.Night, onBackground = Color(0xFFD4E2DB),
    surface = Brand.Night, onSurface = Color(0xFFD4E2DB),
    surfaceVariant = Color(0xFF0E2D20), onSurfaceVariant = Color(0xFFAAC1B5),
    surfaceContainerLowest = Brand.Night, surfaceContainerLow = Color(0xFF0E2D20),
    surfaceContainer = Color(0xFF0E2D20), surfaceContainerHigh = Color(0xFF234234), surfaceContainerHighest = Color(0xFF234234),
    outline = Color(0xFF7E978B), outlineVariant = Color(0xFF234234),
    error = Color(0xFFFFB4AB), onError = Color(0xFF690005),
    errorContainer = Color(0xFF5C1512), onErrorContainer = Color(0xFFFFDAD6),
)

private val ParkyShapes = Shapes(
    extraSmall = RoundedCornerShape(6.dp),
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(22.dp),
)

private val LocalColors = staticCompositionLocalOf { LightExtra }
private val LocalReduceMotion = staticCompositionLocalOf { false }

object ParkyTheme {
    val colors: ParkyColors @Composable @ReadOnlyComposable get() = LocalColors.current
    /** La persona apagó las animaciones en su teléfono */
    val reduceMotion: Boolean @Composable @ReadOnlyComposable get() = LocalReduceMotion.current
    val easing = CubicBezierEasing(0.2f, 0.8f, 0.2f, 1f)
    val margin = 20.dp
}

@Composable
fun ParkyTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    val context = LocalContext.current
    val reduceMotion = remember {
        Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    }
    CompositionLocalProvider(LocalColors provides if (dark) DarkExtra else LightExtra, LocalReduceMotion provides reduceMotion) {
        MaterialTheme(if (dark) Dark else Light, shapes = ParkyShapes, typography = ParkyTypography, content = content)
    }
}

/** La sala: oscura siempre, con el color del póster */
@Composable
fun RoomTheme(tint: Tint, content: @Composable () -> Unit) {
    val room = remember(tint) {
        val background = Color(tint.background)
        val surface = Color(tint.surface)
        val secondary = Color(tint.secondary)
        Dark.copy(
            background = background, onBackground = Color.White, surface = background, onSurface = Color.White,
            surfaceVariant = surface, onSurfaceVariant = secondary,
            surfaceContainerLowest = background, surfaceContainerLow = surface, surfaceContainer = surface,
            surfaceContainerHigh = surface, surfaceContainerHighest = surface,
            primaryContainer = surface, onPrimaryContainer = Color.White, secondaryContainer = surface, onSecondaryContainer = Color.White,
            outline = secondary, outlineVariant = Color(tint.outline),
        )
    }
    val extra = remember(room) { DarkExtra.copy(stub = room.surfaceContainer, onStub = Color.White) }
    CompositionLocalProvider(LocalColors provides extra) {
        MaterialTheme(room, shapes = ParkyShapes, typography = ParkyTypography, content = content)
    }
}

/** Íconos oscuros o claros, según lo que tengan detrás. Se decide una vez, para toda la app */
@Composable
fun SystemBarIcons(darkStatus: Boolean, darkNavigation: Boolean) {
    val view = LocalView.current
    val window = (view.context as? Activity)?.window ?: return
    SideEffect {
        WindowCompat.getInsetsController(window, view).run {
            isAppearanceLightStatusBars = darkStatus
            isAppearanceLightNavigationBars = darkNavigation
        }
    }
}
