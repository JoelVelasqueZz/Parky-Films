package com.parkyfilms.app.tickets

import android.content.res.Resources
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import com.parkyfilms.app.R
import com.parkyfilms.core.designsystem.component.PurchaseStub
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

/** Una entrada en pequeño, con la forma del talón: al tocarla se abre */
@Composable
fun TicketStub(ticket: Ticket, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val status = when {
        ticket.usedAt != null -> stringResource(R.string.ticket_used_short)
        ticket.changePending -> stringResource(R.string.showtime_moved)
        else -> startsIn(ticket)
    }
    val seats = ticket.seats.joinToString(", ")
    PurchaseStub(
        // Una lista larga taparía lo que hay detrás; completa está en la entrada
        if (ticket.seats.size > 4) stringResource(R.string.many_seats, ticket.seats.size) else seats,
        ticket.movieTitle, stringResource(if (ticket.changePending) R.string.review else R.string.open_ticket), null,
        stringResource(R.string.open_ticket_description, ticket.movieTitle, seats, status), onClick, modifier, time = status,
    )
}

/** La hora, al cambiar cada minuto */
@Composable
fun rememberNow() = produceState(Instant.now()) {
    while (true) {
        delay(60_000 - System.currentTimeMillis() % 60_000 + 50)
        value = Instant.now()
    }
}
