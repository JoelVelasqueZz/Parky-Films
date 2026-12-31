package com.parkyfilms.app.staff

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.auth.Field
import com.parkyfilms.app.auth.FormFailure
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.rememberFormFocus
import com.parkyfilms.app.common.text
import com.parkyfilms.app.movies.ParkyTabs
import com.parkyfilms.app.orders.StateText
import com.parkyfilms.app.scan.CodeScanner
import com.parkyfilms.app.scan.Scan
import com.parkyfilms.app.scan.ScanViewModel
import com.parkyfilms.app.scan.rememberCodeScanner
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTopBar
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.TodayShow
import com.parkyfilms.core.model.clock

private const val BAR = 1

/** Pantallas del personal del cine, aparte de la compra */
@Composable
fun StaffScreen(onBack: () -> Unit, scanner: CodeScanner = rememberCodeScanner(), door: DoorViewModel = hiltViewModel(), desk: RewardDeskViewModel = hiltViewModel(), queue: BarQueueViewModel = hiltViewModel(), bar: BarScanViewModel = hiltViewModel()) {
    // Antes de los resultados: al cerrarlos se sigue en la misma pestaña
    var tab by rememberSaveable { mutableIntStateOf(0) }
    val result by door.result.collectAsStateWithLifecycle()
    val shown = result
    if (shown != null) {
        BackHandler(onBack = door::close)
        DoorResultPage(shown, door::close, door::again) { door.close(); door.scan(scanner) }
        return
    }
    val delivery by desk.result.collectAsStateWithLifecycle()
    delivery?.let {
        BackHandler(onBack = desk::close)
        DeskResultPage(it, desk::close, desk::again) { desk.close(); desk.scan(scanner) }
        return
    }
    val purchase by bar.result.collectAsStateWithLifecycle()
    purchase?.let {
        BackHandler(onBack = bar::close)
        BarScanPage(it, bar::close, bar::again, { bar.close(); bar.scan(scanner) }) { order -> bar.close(); queue.advance(order) }
        return
    }
    Column(Modifier.fillMaxSize().imePadding()) {
        ParkyTopBar(stringResource(R.string.staff_mode), onBack, stringResource(R.string.back))
        ParkyTabs(listOf(R.string.staff_door, R.string.staff_bar, R.string.staff_rewards), tab) { tab = it }
        when (tab) {
            BAR -> {
                BarScanner(bar, scanner)
                BarQueue(queue)
            }
            else -> Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = ParkyTheme.margin, vertical = 16.dp), Arrangement.spacedBy(12.dp)) {
                if (tab == 0) Door(door, scanner) else RewardDesk(desk, scanner)
            }
        }
    }
}

@Composable
private fun ColumnScope.Door(model: DoorViewModel, scanner: CodeScanner) {
    val form by model.state.collectAsStateWithLifecycle()
    val today by model.shows.collectAsStateWithLifecycle()
    LifecycleResumeEffect(Unit) { model.refresh(); onPauseOrDispose {} }
    FormFailure(form.failure)
    ParkyButton(stringResource(R.string.scan_ticket), { model.scan(scanner) }, Modifier.fillMaxWidth(), busy = form.busy, busyLabel = stringResource(R.string.working), icon = ParkyIcon.Scan)
    val focus = rememberFormFocus(form, ScanViewModel.CODE)
    model.Field(form, ScanViewModel.CODE, stringResource(R.string.ticket_code), focus, help = stringResource(R.string.ticket_code_help), capitalization = KeyboardCapitalization.Characters, onDone = model::send)
    ParkyButton(stringResource(R.string.check_ticket), model::send, Modifier.fillMaxWidth(), ButtonKind.Secondary, enabled = !form.busy)

    SectionTitle(stringResource(R.string.shows_today), Modifier.padding(top = 16.dp))
    val shows = today.shows
    val failure = today.failure
    when {
        shows == null && failure != null -> FailureState(failure, model::refresh)
        shows == null -> Column(Modifier.loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(12.dp)) { repeat(4) { Skeleton(Modifier.fillMaxWidth().height(64.dp)) } }
        else -> {
            failure?.let { Notice(it.text(), kind = NoticeKind.Offline) }
            if (shows.isEmpty()) Text(stringResource(R.string.no_shows_today), color = MaterialTheme.colorScheme.onSurfaceVariant)
            Column { for (show in shows) ShowRow(show) }
        }
    }
}

@Composable
private fun ShowRow(show: TodayShow) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val over = show.finished || show.cancelled
    // Con letra muy grande no caben tres columnas
    val wide = LocalDensity.current.fontScale > 1.3f
    val count = @Composable {
        Text(stringResource(R.string.entered_count, show.entered, show.sold), color = if (over) muted else ParkyTheme.colors.title, style = dataStyle(18.sp))
        Text(stringResource(R.string.have_entered), color = muted, style = MaterialTheme.typography.bodySmall)
    }
    Row(Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}.padding(vertical = 12.dp), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
        Text(clock(show.time), color = if (over) muted else ParkyTheme.colors.title, style = dataStyle(24.sp))
        Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
            Text(show.title, color = if (over) muted else ParkyTheme.colors.title, style = MaterialTheme.typography.titleSmall)
            Text(listOfNotNull(show.room, show.format, show.ageRating).joinToString(", "), color = muted, style = MaterialTheme.typography.bodySmall)
            if (show.cancelled) StateText(R.string.show_cancelled, NoticeKind.Error) else if (show.finished) StateText(R.string.show_finished, NoticeKind.Info)
            if (wide) Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) { count() }
        }
        if (!wide) Column(horizontalAlignment = Alignment.End) { count() }
    }
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
}
