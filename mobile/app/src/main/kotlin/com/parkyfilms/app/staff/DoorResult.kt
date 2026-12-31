package com.parkyfilms.app.staff

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
import com.parkyfilms.app.booking.formatName
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.CheckResult
import com.parkyfilms.core.model.TicketCheck
import com.parkyfilms.core.model.TicketType
import com.parkyfilms.core.model.atCinema
import com.parkyfilms.core.model.clock
import com.parkyfilms.core.model.dayInText
import com.parkyfilms.core.model.dayName
import java.time.Instant

private val DoorResult.tone: Tone get() = when (this) {
    is DoorResult.Answer -> when (check.result) {
        CheckResult.VALID -> Tone.Pass
        CheckResult.USED -> Tone.Used
        else -> Tone.Invalid
    }
    DoorResult.NotSent, DoorResult.Unsure -> Tone.Unknown
}

@Composable
fun DoorResultPage(result: DoorResult, onClose: () -> Unit, onAgain: () -> Unit, onNext: () -> Unit) {
    val retry = result.tone == Tone.Unknown
    ResultPage(result, result.tone, if (retry) R.string.check_again else R.string.scan_next, if (retry) onAgain else onNext, if (retry) R.string.cancel else R.string.done, onClose) {
        Headline(result)
        (result as? DoorResult.Answer)?.check?.let { Details(it, result.tone) }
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
                CheckResult.FAKE -> stringResource(if (check.onlyBar) R.string.ticket_only_bar else R.string.ticket_fake)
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
