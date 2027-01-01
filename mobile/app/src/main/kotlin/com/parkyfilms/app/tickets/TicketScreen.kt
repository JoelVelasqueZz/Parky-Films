package com.parkyfilms.app.tickets

import android.Manifest
import android.app.Activity
import android.os.Build
import android.view.WindowManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.graphics.createBitmap
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.booking.formatName
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.TicketShape
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.Brand
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.Ticket
import com.parkyfilms.core.model.atCinema
import com.parkyfilms.core.model.clock
import com.parkyfilms.core.model.dayInText
import com.parkyfilms.core.model.longDay

/**
 * La entrada, sola en la oscuridad: es lo que se enseña en la puerta.
 *
 * @param pointsEarned si se acaba de comprar, los puntos que dejó
 * @param receiptTo y el correo al que va el comprobante
 */
@Composable
fun TicketScreen(
    orderId: String,
    pointsEarned: Int?,
    receiptTo: String?,
    onClose: () -> Unit,
    onOrder: () -> Unit,
    onNoTicket: () -> Unit,
    model: TicketViewModel = hiltViewModel<TicketViewModel, TicketViewModel.Factory> { it.create(orderId) },
) {
    val state by model.state.collectAsStateWithLifecycle()
    val ticket = state.ticket
    val now by rememberNow()
    // Una compra solo de snacks no tiene entrada: se muestra la compra
    LaunchedEffect(state) { if (pointsEarned != null && ticket == null && !state.loading && state.failure == null) onNoTicket() }
    ShowPage(ticket?.let { startsIn(it) } ?: stringResource(R.string.ticket_title), onClose) {
        when {
            ticket != null -> {
                FullBrightness()
                pointsEarned?.let {
                    val text = if (it > 0) pluralStringResource(R.plurals.points_earned, it, it) else stringResource(R.string.purchase_ready)
                    Text(text, Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite }, Brand.Yellow, style = MaterialTheme.typography.titleMedium)
                }
                receiptTo?.let { Text(stringResource(R.string.receipt_to, it), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
                if (ticket.changePending) Notice(stringResource(R.string.change_help), kind = NoticeKind.Attention, title = stringResource(R.string.showtime_moved)) {
                    ParkyTextButton(stringResource(R.string.review), onOrder, Modifier.offset(x = (-12).dp))
                }
                TornTicket(ticket, justBought = pointsEarned != null)
                Text(
                    ticket.usedAt?.let { stringResource(R.string.ticket_used, clock(it.atCinema().toLocalTime())) } ?: pluralStringResource(R.plurals.show_at_door, ticket.seats.size, ticket.seats.size),
                    textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyLarge,
                )
                if (ticket.snacksToCollect) Text(stringResource(R.string.ticket_for_snacks), textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyLarge)
                if (ticket.usedAt == null) Reminder(model, ticket)
                state.cancelUntil?.let {
                    val until = it.atCinema()
                    Text(
                        stringResource(R.string.cancel_until, dayInText(until.toLocalDate(), now.atCinema().toLocalDate()), clock(until.toLocalTime())),
                        color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center, style = MaterialTheme.typography.bodySmall,
                    )
                }
                ParkyButton(stringResource(R.string.see_order), onOrder, Modifier.fillMaxWidth(), ButtonKind.Secondary)
            }
            state.failure != null -> FailureState(state.failure!!, model::refresh)
            state.loading || pointsEarned != null -> Skeleton(Modifier.fillMaxWidth().aspectRatio(0.62f).loadingRegion(stringResource(R.string.loading)))
            else -> MessageState(ParkyIcon.Ticket, stringResource(R.string.ticket_gone), stringResource(R.string.ticket_gone_help)) { ParkyButton(stringResource(R.string.see_order), onOrder) }
        }
    }
}

/** Una página a oscuras para lo que se enseña y se entrega: la entrada o una recompensa */
@Composable
fun ShowPage(title: String, onClose: () -> Unit, content: @Composable ColumnScope.() -> Unit) = ParkyTheme(dark = true) {
    CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onBackground) {
        Column(Modifier.fillMaxSize().background(Brand.Night).statusBarsPadding().verticalScroll(rememberScrollState()).navigationBarsPadding().padding(bottom = 16.dp)) {
            Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(start = 6.dp, end = ParkyTheme.margin), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
                IconButton(onClose) { ParkyIcon(ParkyIcon.Close, label = stringResource(R.string.close)) }
                Text(title, Modifier.weight(1f).semantics { heading() }, ParkyTheme.colors.title, style = MaterialTheme.typography.titleLarge)
            }
            Column(Modifier.fillMaxWidth().padding(horizontal = ParkyTheme.margin), Arrangement.spacedBy(14.dp), Alignment.CenterHorizontally, content)
        }
    }
}

/** Al comprarla sube desde el talón, como recién arrancada. Es el único gesto grande de la app */
@Composable
private fun TornTicket(ticket: Ticket, justBought: Boolean) {
    var arrived by rememberSaveable { mutableStateOf(!justBought) }
    val still = ParkyTheme.reduceMotion
    val progress = remember { Animatable(if (arrived || still) 1f else 0f) }
    LaunchedEffect(Unit) { progress.animateTo(1f, tween(600, easing = ParkyTheme.easing)); arrived = true }
    val lift = 420.dp
    TicketPaper(
        Modifier.widthIn(max = 460.dp).graphicsLayer {
            val left = 1f - progress.value
            translationY = left * lift.toPx()
            rotationZ = left * -5f
            alpha = (progress.value * 3).coerceAtMost(1f)
        },
        head = {
            Text(ticket.movieTitle, style = MaterialTheme.typography.headlineMedium)
            Text(longDay(ticket.date).replaceFirstChar(Char::titlecase), style = MaterialTheme.typography.bodyLarge)
            FlowRow(Modifier.fillMaxWidth().padding(top = 6.dp), Arrangement.SpaceBetween, Arrangement.spacedBy(8.dp)) {
                Data(stringResource(R.string.ticket_place), ticket.room.removePrefix("Sala ").ifBlank { ticket.room })
                Data(pluralStringResource(R.plurals.ticket_seats, ticket.seats.size), ticket.seats.joinToString(", "))
                Data(stringResource(R.string.ticket_time), clock(ticket.time))
            }
            ticket.format?.let { Text(formatName(it, ticket.language), style = MaterialTheme.typography.bodyMedium) }
        },
    ) { QrCode(ticket.qrContent, ticket.code, faded = ticket.usedAt != null) }
}

/** El papel amarillo con sus muescas: arriba qué es, abajo el código que se entrega */
@Composable
fun TicketPaper(modifier: Modifier, head: @Composable ColumnScope.() -> Unit, code: @Composable ColumnScope.() -> Unit) {
    var cut by remember { mutableFloatStateOf(0f) }
    val edge = with(LocalDensity.current) { 20.dp.toPx() }
    Column(
        modifier.fillMaxWidth().clip(TicketShape(22.dp, 11.dp) { cut }).background(Brand.Yellow)
            .drawBehind {
                if (cut > 0f) drawLine(
                    Brand.Ink.copy(alpha = 0.55f), Offset(20.dp.toPx(), cut), Offset(size.width - 20.dp.toPx(), cut), 1.5.dp.toPx(),
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(5.dp.toPx(), 4.dp.toPx())),
                )
            }
            .padding(vertical = 20.dp),
    ) {
        CompositionLocalProvider(LocalContentColor provides Brand.Ink) {
            Column(Modifier.padding(horizontal = 22.dp).semantics(mergeDescendants = true) {}, Arrangement.spacedBy(6.dp), content = head)
            Box(Modifier.fillMaxWidth().padding(vertical = 16.dp).onPlaced { cut = it.positionInParent().y + edge })
            Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally, code)
        }
    }
}

@Composable
private fun Data(name: String, value: String) {
    Column {
        Text(name, style = MaterialTheme.typography.labelMedium)
        Text(value, style = dataStyle(32.sp))
    }
}

/**
 * El QR con su código debajo. Se dibuja en el teléfono: por eso funciona sin conexión.
 *
 * @param faded ya no sirve
 */
@Composable
fun QrCode(content: String, code: String, faded: Boolean) {
    val spelled = code.toList().joinToString(" ")
    val image = remember(content) {
        val matrix = qrMatrix(content)
        createBitmap(matrix.width, matrix.height).apply {
            for (x in 0 until width) for (y in 0 until height) setPixel(x, y, if (matrix[x, y]) android.graphics.Color.BLACK else android.graphics.Color.WHITE)
        }.asImageBitmap()
    }
    Image(
        image, stringResource(R.string.qr_label, spelled),
        Modifier.size(232.dp).clip(MaterialTheme.shapes.medium).graphicsLayer { alpha = if (faded) 0.35f else 1f },
        contentScale = ContentScale.FillBounds, filterQuality = FilterQuality.None,
    )
    Text(code, Modifier.semantics { contentDescription = spelled }, style = dataStyle(26.sp).copy(letterSpacing = 2.sp))
}

/** El lector de la puerta necesita luz. Al salir, el brillo vuelve al de la persona */
@Composable
fun FullBrightness() {
    val window = (LocalView.current.context as? Activity)?.window ?: return
    DisposableEffect(window) {
        window.attributes = window.attributes.apply { screenBrightness = 1f }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        onDispose {
            window.attributes = window.attributes.apply { screenBrightness = WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE }
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }
}

/** Se ofrece aquí, cuando ya hay algo que recordar, y una sola vez */
@Composable
private fun Reminder(model: TicketViewModel, ticket: Ticket) {
    val minutes by model.reminderMinutes.collectAsStateWithLifecycle()
    val offers by model.offersReminder.collectAsStateWithLifecycle()
    var allowed by remember { mutableStateOf(model.remindersAllowed) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { allowed = model.remindersAllowed; model.reminderOffered() }
    val now by rememberNow()
    val before = minutes ?: return
    if (remindersFor(listOf(ticket), before, now).isEmpty()) return
    if (allowed) Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        ParkyIcon(ParkyIcon.Bell, Modifier.size(20.dp), tint = Brand.Yellow)
        Text(stringResource(R.string.reminder_on, minutesText(before)), style = MaterialTheme.typography.bodyMedium)
    } else if (offers && Build.VERSION.SDK_INT >= 33) Notice(stringResource(R.string.reminder_offer)) {
        ParkyTextButton(stringResource(R.string.reminder_accept), { ask.launch(Manifest.permission.POST_NOTIFICATIONS) }, Modifier.offset(x = (-12).dp))
    }
}

/** «2 h» o «30 min» */
@Composable
fun minutesText(minutes: Int): String =
    if (minutes % 60 == 0) stringResource(R.string.hours_count, minutes / 60) else stringResource(R.string.minutes_count, minutes)
