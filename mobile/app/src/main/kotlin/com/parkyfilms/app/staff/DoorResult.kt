package com.parkyfilms.app.staff

import android.os.VibrationEffect
import android.os.Vibrator
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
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
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.parkyfilms.app.R
import com.parkyfilms.app.auth.Check
import com.parkyfilms.app.booking.formatName
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.theme.Brand
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.CheckResult
import com.parkyfilms.core.model.TicketCheck
import com.parkyfilms.core.model.TicketType
import com.parkyfilms.core.model.atCinema
import com.parkyfilms.core.model.clock
import com.parkyfilms.core.model.dayInText
import com.parkyfilms.core.model.dayName
import java.time.Instant
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.map

/** Cada resultado tiene color, ícono, palabras y vibración propios: basta con uno de ellos para entenderlo */
private enum class Tone(val back: Color, val ink: Color, val icon: ParkyIcon, val buzz: LongArray) {
    Pass(Brand.Green, Color.White, ParkyIcon.Check, longArrayOf(0, 120)),
    Used(Color(0xFFFFB84D), Brand.Ink, ParkyIcon.Copy, longArrayOf(0, 160, 120, 160)),
    Invalid(Color(0xFF8C1D18), Color.White, ParkyIcon.Close, longArrayOf(0, 600)),
    Unknown(Color(0xFF3A4742), Color.White, ParkyIcon.Offline, longArrayOf(0, 90, 90, 90, 90, 90)),
}

private val DoorResult.tone: Tone get() = when (this) {
    is DoorResult.Answer -> when (check.result) {
        CheckResult.VALID -> Tone.Pass
        CheckResult.USED -> Tone.Used
        else -> Tone.Invalid
    }
    DoorResult.NotSent, DoorResult.Unsure -> Tone.Unknown
}

/** Ocupa toda la pantalla: se mira un segundo, con gente esperando */
@Composable
fun DoorResultPage(result: DoorResult, onClose: () -> Unit, onAgain: () -> Unit, onNext: () -> Unit) {
    val tone = result.tone
    Buzz(result, tone.buzz)
    Column(Modifier.fillMaxSize().statusBarsPadding().padding(top = 8.dp).clip(RoundedCornerShape(topStart = 22.dp, topEnd = 22.dp)).background(tone.back).navigationBarsPadding()) {
        CompositionLocalProvider(LocalContentColor provides tone.ink) {
            Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(24.dp), Arrangement.spacedBy(8.dp)) {
                ParkyIcon(tone.icon, Modifier.size(64.dp))
                Headline(result)
                (result as? DoorResult.Answer)?.check?.let { Details(it, tone) }
            }
            val retry = tone == Tone.Unknown
            Column(Modifier.padding(horizontal = 24.dp, vertical = 16.dp), Arrangement.spacedBy(10.dp)) {
                Choice(stringResource(if (retry) R.string.check_again else R.string.scan_next), if (retry) onAgain else onNext, tone.ink, tone.back)
                Choice(stringResource(if (retry) R.string.cancel else R.string.done), onClose, Color.Transparent, tone.ink)
            }
        }
    }
}

@Composable
private fun Headline(result: DoorResult) {
    val check = (result as? DoorResult.Answer)?.check
    val people = check?.takeIf { it.result == CheckResult.VALID }?.people
    val spoken = people?.let { pluralStringResource(R.plurals.can_enter_people, it, it) }
    Column(Modifier.semantics(mergeDescendants = true) { heading(); liveRegion = LiveRegionMode.Assertive }, Arrangement.spacedBy(8.dp)) {
        Text(
            when {
                people != null -> pluralStringResource(R.plurals.can_enter, people)
                check?.result == CheckResult.USED -> stringResource(R.string.already_used)
                check != null -> stringResource(R.string.not_valid)
                result == DoorResult.NotSent -> stringResource(R.string.not_checked)
                else -> stringResource(R.string.not_sure)
            },
            if (spoken == null) Modifier else Modifier.semantics { contentDescription = spoken }, style = MaterialTheme.typography.displayLarge,
        )
        if (people != null) Text(people.toString(), Modifier.clearAndSetSemantics {}, style = dataStyle(132.sp)) else Text(
            when (check?.result) {
                CheckResult.USED -> check.usedAt?.atCinema()?.let { stringResource(R.string.used_at, dayInText(it.toLocalDate(), Instant.now().atCinema().toLocalDate()), clock(it.toLocalTime())) }.orEmpty()
                CheckResult.EARLY -> stringResource(R.string.not_open_yet)
                CheckResult.FINISHED -> stringResource(R.string.show_is_over)
                CheckResult.CANCELLED -> stringResource(R.string.ticket_cancelled)
                null -> stringResource(if (result == DoorResult.NotSent) R.string.not_checked_help else R.string.not_sure_help)
                else -> stringResource(R.string.ticket_fake)
            },
            style = MaterialTheme.typography.titleLarge,
        )
        if (result is DoorResult.Answer && result.maybeOurs) Text(stringResource(R.string.maybe_ours), style = MaterialTheme.typography.bodyLarge)
    }
}

@Composable
private fun Details(check: TicketCheck, tone: Tone) {
    val valid = check.result == CheckResult.VALID
    if (valid) {
        Text(check.types.filterValues { it > 0 }.toSortedMap().map { (type, count) -> countOf(type, count) }.joinToString(", "), style = MaterialTheme.typography.titleLarge)
        check.show?.minAge?.let { Ask(stringResource(R.string.ask_age, it), tone) }
        if (check.reducedFare) Ask(stringResource(R.string.ask_fares), tone)
    }
    val show = check.show ?: return
    HorizontalDivider(Modifier.padding(vertical = 10.dp), color = tone.ink.copy(alpha = 0.35f))
    Column(Modifier.semantics(mergeDescendants = true) {}, Arrangement.spacedBy(4.dp)) {
        Text(show.title, style = MaterialTheme.typography.titleLarge)
        Text(stringResource(R.string.day_time_room, dayName(show.date, Instant.now().atCinema().toLocalDate()), clock(show.time), show.room), style = dataStyle(24.sp))
        show.format?.let { Text(formatName(it, show.language), style = MaterialTheme.typography.bodyLarge) }
        if (check.seats.isNotEmpty()) Text(pluralStringResource(R.plurals.ticket_seats, check.seats.size) + " " + check.seats.joinToString(", "), style = dataStyle(24.sp))
    }
}

@Composable
private fun countOf(type: TicketType, count: Int): String = when (type) {
    TicketType.ADULT -> pluralStringResource(R.plurals.count_adult, count, count)
    TicketType.CHILD -> pluralStringResource(R.plurals.count_child, count, count)
    TicketType.SENIOR -> stringResource(R.string.count_senior, count)
    TicketType.DISABILITY -> stringResource(R.string.count_disability, count)
}

/** Algo que hay que pedir antes de dejar pasar */
@Composable
private fun Ask(text: String, tone: Tone) = Row(
    Modifier.fillMaxWidth().padding(top = 4.dp).clip(MaterialTheme.shapes.medium).background(tone.ink).padding(14.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    ParkyIcon(ParkyIcon.Badge, tint = tone.back)
    Text(text, color = tone.back, style = MaterialTheme.typography.titleMedium)
}

@Composable
private fun Choice(text: String, onClick: () -> Unit, back: Color, ink: Color) = Button(
    onClick, Modifier.fillMaxWidth().heightIn(min = 54.dp), shape = MaterialTheme.shapes.medium,
    colors = ButtonDefaults.buttonColors(containerColor = back, contentColor = ink), elevation = null,
) { Text(text, style = MaterialTheme.typography.labelLarge) }

/** Vibra una vez por resultado, no cada vez que se dibuja */
@Composable
private fun Buzz(result: DoorResult, pattern: LongArray) {
    val context = LocalContext.current
    LaunchedEffect(result) { context.getSystemService(Vibrator::class.java)?.vibrate(VibrationEffect.createWaveform(pattern, -1)) }
}
