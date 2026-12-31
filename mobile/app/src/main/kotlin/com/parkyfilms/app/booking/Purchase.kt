package com.parkyfilms.app.booking

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.parkyfilms.app.R
import com.parkyfilms.app.common.assetUrl
import com.parkyfilms.app.common.languageName
import com.parkyfilms.core.designsystem.component.ParkyTopBar
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.RoomTheme
import com.parkyfilms.core.designsystem.theme.rememberTint
import com.parkyfilms.core.model.HeldShowtime
import com.parkyfilms.core.model.TicketType
import com.parkyfilms.core.model.clock
import java.util.Locale

/** Las pantallas de la compra: oscuras, con el color de la película y el talón abajo */
@Composable
fun PurchasePage(title: String, poster: String?, onBack: () -> Unit, stub: @Composable () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    val lobby = MaterialTheme.colorScheme.background
    RoomTheme(rememberTint(assetUrl(poster))) {
        val room = MaterialTheme.colorScheme.background
        // Las luces bajan solo la primera vez
        var dark by rememberSaveable { mutableStateOf(false) }
        LaunchedEffect(Unit) { dark = true }
        val background by animateColorAsState(if (dark || ParkyTheme.reduceMotion) room else lobby, tween(400), label = "luces")
        CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurface) {
            Column(Modifier.fillMaxSize().background(background)) {
                ParkyTopBar(title, onBack, stringResource(R.string.back))
                Column(Modifier.weight(1f), content = content)
                Box(Modifier.navigationBarsPadding().padding(start = 14.dp, end = 14.dp, top = 8.dp, bottom = 10.dp)) { stub() }
            }
        }
    }
}

/** «7:32», o `null` si el tiempo no corre */
@Composable
fun timeLeft(seconds: Int): String? =
    if (seconds <= 0) null else stringResource(R.string.time_left, String.format(Locale.US, "%d:%02d", seconds / 60, seconds % 60))

/** Avisa a los lectores de pantalla en el minuto 5, el 2 y el 1, no cada segundo */
@Composable
fun TimeAnnouncer(seconds: Int) {
    val mark = listOf(60, 120, 300).firstOrNull { seconds in 1..it } ?: return
    // Quien llega a la pantalla entre dos avisos oye lo que de verdad queda
    val minutes = remember(mark) { ((seconds + 30) / 60).coerceAtLeast(1) }
    val text = pluralStringResource(R.plurals.minutes_left, minutes, minutes)
    Box(Modifier.size(1.dp).semantics { contentDescription = text; liveRegion = LiveRegionMode.Polite })
}

@Composable
fun ticketName(type: TicketType): String = stringResource(
    when (type) {
        TicketType.ADULT -> R.string.ticket_adult
        TicketType.CHILD -> R.string.ticket_child
        TicketType.SENIOR -> R.string.ticket_senior
        TicketType.DISABILITY -> R.string.ticket_disability
    },
)

/** «Sala 4, 19:50» */
@Composable
fun HeldShowtime.placeAndTime(): String = stringResource(R.string.place_time, room, clock(time))

@Composable
fun formatName(format: String, language: String?): String = stringResource(R.string.format_language, format, languageName(language).lowercase())
