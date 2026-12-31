package com.parkyfilms.app.tickets

import android.content.res.Resources
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import com.parkyfilms.app.R
import com.parkyfilms.core.model.Ticket
import java.time.Instant
import kotlinx.coroutines.delay

/** «42 min», «2 h 5 min» o «3 días» */
fun Countdown.text(resources: Resources): String = when (this) {
    Countdown.Started -> resources.getString(R.string.minutes_count, 0)
    is Countdown.Minutes -> resources.getString(R.string.minutes_count, minutes)
    is Countdown.Hours -> if (minutes == 0) resources.getString(R.string.hours_count, hours) else resources.getString(R.string.hours_minutes, hours, minutes)
    is Countdown.Days -> resources.getQuantityString(R.plurals.days_count, days, days)
}

/** «Empieza en 42 min». Se pone al día solo */
@Composable
fun startsIn(ticket: Ticket): String {
    val now by rememberNow()
    val left = countdown(ticket.startsAt, now)
    return if (left == Countdown.Started) stringResource(R.string.already_started) else stringResource(R.string.starts_in, left.text(LocalResources.current))
}

/** La hora, al cambiar cada minuto */
@Composable
fun rememberNow() = produceState(Instant.now()) {
    while (true) {
        delay(60_000 - System.currentTimeMillis() % 60_000 + 50)
        value = Instant.now()
    }
}
