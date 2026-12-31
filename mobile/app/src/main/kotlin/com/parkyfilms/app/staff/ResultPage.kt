package com.parkyfilms.app.staff

import android.os.VibrationEffect
import android.os.Vibrator
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.parkyfilms.app.auth.Check
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.theme.Brand

/** Cada resultado tiene color, ícono, palabras y vibración propios: basta con uno de ellos para entenderlo */
enum class Tone(val back: Color, val ink: Color, val icon: ParkyIcon, val buzz: LongArray) {
    Pass(Brand.Green, Color.White, ParkyIcon.Check, longArrayOf(0, 120)),
    Used(Color(0xFFFFB84D), Brand.Ink, ParkyIcon.Copy, longArrayOf(0, 160, 120, 160)),
    Invalid(Color(0xFF8C1D18), Color.White, ParkyIcon.Close, longArrayOf(0, 600)),
    Unknown(Color(0xFF3A4742), Color.White, ParkyIcon.Offline, longArrayOf(0, 90, 90, 90, 90, 90)),
}

/** Ocupa toda la pantalla: se mira un segundo, con gente esperando */
@Composable
fun ResultPage(result: Any, tone: Tone, @StringRes main: Int, onMain: () -> Unit, @StringRes other: Int, onOther: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Buzz(result, tone.buzz)
    Column(Modifier.fillMaxSize().statusBarsPadding().padding(top = 8.dp).clip(RoundedCornerShape(topStart = 22.dp, topEnd = 22.dp)).background(tone.back).navigationBarsPadding()) {
        CompositionLocalProvider(LocalContentColor provides tone.ink) {
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(24.dp), Arrangement.spacedBy(8.dp)) {
                ParkyIcon(tone.icon, Modifier.size(64.dp))
                content()
            }
            Column(Modifier.padding(horizontal = 24.dp, vertical = 16.dp), Arrangement.spacedBy(10.dp)) {
                Choice(stringResource(main), onMain, tone.ink, tone.back)
                Choice(stringResource(other), onOther, Color.Transparent, tone.ink)
            }
        }
    }
}

@Composable
private fun Choice(text: String, onClick: () -> Unit, back: Color, ink: Color) = Button(
    onClick, Modifier.fillMaxWidth().heightIn(min = 54.dp), shape = MaterialTheme.shapes.medium,
    colors = ButtonDefaults.buttonColors(containerColor = back, contentColor = ink), elevation = null,
) { Text(text, style = MaterialTheme.typography.labelLarge) }

/** Vibra una vez por resultado, no cada vez que se dibuja */
@Composable
private fun Buzz(result: Any, pattern: LongArray) {
    val context = LocalContext.current
    LaunchedEffect(result) { context.getSystemService(Vibrator::class.java)?.vibrate(VibrationEffect.createWaveform(pattern, -1)) }
}
