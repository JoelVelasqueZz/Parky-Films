package com.parkyfilms.app.profile

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.BuildConfig
import com.parkyfilms.app.R
import com.parkyfilms.app.navigation.ChangePassword
import com.parkyfilms.app.navigation.DeleteAccount
import com.parkyfilms.app.navigation.Favorites
import com.parkyfilms.app.navigation.History
import com.parkyfilms.app.navigation.LegalText
import com.parkyfilms.app.navigation.Login
import com.parkyfilms.app.navigation.MyReviews
import com.parkyfilms.app.navigation.OrderView
import com.parkyfilms.app.navigation.PaymentData
import com.parkyfilms.app.navigation.Personal
import com.parkyfilms.app.navigation.Pickup
import com.parkyfilms.app.navigation.PreferenceSettings
import com.parkyfilms.app.navigation.Questions
import com.parkyfilms.app.navigation.Register
import com.parkyfilms.app.navigation.ReminderSettings
import com.parkyfilms.app.navigation.Route
import com.parkyfilms.app.navigation.Snacks
import com.parkyfilms.app.navigation.Staff
import com.parkyfilms.app.navigation.Support
import com.parkyfilms.app.navigation.TicketView
import com.parkyfilms.app.tickets.TicketStub
import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.data.storage.Document
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.LinkRow
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.model.Points
import com.parkyfilms.core.model.User
import com.parkyfilms.core.model.money
import kotlinx.coroutines.cancel

@Composable
fun ProfileScreen(open: (Route) -> Unit, padding: PaddingValues, model: ProfileViewModel = hiltViewModel()) {
    val session by model.session.collectAsStateWithLifecycle()
    var leaving by rememberSaveable { mutableStateOf(false) }
    if (session == SessionState.Loading) return
    Column(Modifier.fillMaxSize().statusBarsPadding().verticalScroll(rememberScrollState()).padding(bottom = padding.calculateBottomPadding() + 24.dp)) {
        val user = session.user
        if (user == null) Visitor(open) else {
            val tickets by model.tickets.collectAsStateWithLifecycle()
            val points by model.points.collectAsStateWithLifecycle()
            LifecycleResumeEffect(user.id) { model.refresh(); onPauseOrDispose {} }
            Member(user, points)
            // Las tres más cercanas, y al final la que ya se usó. Todas están en «Mis compras»
            for (ticket in tickets.sortedWith(compareBy({ it.usedAt != null }, { it.startsAt })).take(3)) TicketStub(ticket, Modifier.padding(horizontal = 14.dp, vertical = 6.dp)) { open(if (ticket.changePending) OrderView(ticket.orderId) else TicketView(ticket.orderId)) }
            LinkRow(stringResource(R.string.my_orders), { open(History) }, icon = ParkyIcon.Receipt)
            LinkRow(stringResource(R.string.personal_data), { open(Personal) }, icon = ParkyIcon.Person)
            LinkRow(stringResource(R.string.pickup_title), { open(Pickup()) }, icon = ParkyIcon.Snacks)
            LinkRow(stringResource(R.string.payment_data), { open(PaymentData) }, icon = ParkyIcon.Card)
            LinkRow(stringResource(R.string.favorites), { open(Favorites) }, icon = ParkyIcon.Heart)
            LinkRow(stringResource(R.string.my_reviews), { open(MyReviews) }, icon = ParkyIcon.Star)
            LinkRow(stringResource(R.string.preferences), { open(PreferenceSettings) }, icon = ParkyIcon.Sliders)
            if (user.hasPassword) LinkRow(stringResource(R.string.change_password), { open(ChangePassword) }, icon = ParkyIcon.Lock)
            LinkRow(stringResource(R.string.reminders), { open(ReminderSettings) }, icon = ParkyIcon.Bell)
            if (user.staff) {
                HorizontalDivider(Modifier.padding(horizontal = ParkyTheme.margin, vertical = 8.dp), color = MaterialTheme.colorScheme.outlineVariant)
                LinkRow(stringResource(R.string.staff_mode), { open(Staff) }, icon = ParkyIcon.Badge)
            }
        }
        HorizontalDivider(Modifier.padding(horizontal = ParkyTheme.margin, vertical = 8.dp), color = MaterialTheme.colorScheme.outlineVariant)
        LinkRow(stringResource(R.string.questions), { open(Questions) }, icon = ParkyIcon.Help)
        if (!BuildConfig.DEMO) LinkRow(stringResource(R.string.support), { open(Support) }, icon = ParkyIcon.Mail)
        LinkRow(stringResource(R.string.terms), { open(LegalText(privacy = false)) }, icon = ParkyIcon.Document)
        LinkRow(stringResource(R.string.privacy_policy), { open(LegalText(privacy = true)) }, icon = ParkyIcon.Eye)
        // La demo no tiene cuentas que cerrar ni que eliminar
        if (user != null && !BuildConfig.DEMO) {
            LinkRow(stringResource(R.string.sign_out), { leaving = true }, icon = ParkyIcon.Exit)
            LinkRow(stringResource(R.string.delete_account), { open(DeleteAccount) }, icon = ParkyIcon.Trash, color = MaterialTheme.colorScheme.error)
        }
        Text(stringResource(R.string.about, BuildConfig.VERSION_NAME), Modifier.padding(horizontal = ParkyTheme.margin, vertical = 16.dp), MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
    }
    if (leaving) AlertDialog(
        onDismissRequest = { leaving = false },
        title = { Text(stringResource(R.string.sign_out_title)) },
        text = { Text(stringResource(R.string.sign_out_text)) },
        confirmButton = { ParkyTextButton(stringResource(R.string.sign_out), { leaving = false; model.signOut() }) },
        dismissButton = { ParkyTextButton(stringResource(R.string.cancel), { leaving = false }) },
    )
}

@Composable
private fun Visitor(open: (Route) -> Unit) {
    Column(Modifier.fillMaxWidth().padding(ParkyTheme.margin), Arrangement.spacedBy(12.dp)) {
        Text(stringResource(R.string.visitor_title), Modifier.padding(top = 12.dp).semantics { heading() }, ParkyTheme.colors.title, style = MaterialTheme.typography.headlineMedium)
        Text(stringResource(R.string.visitor_text), Modifier.padding(bottom = 8.dp), MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
        ParkyButton(stringResource(R.string.sign_in), { open(Login) }, Modifier.fillMaxWidth())
        ParkyButton(stringResource(R.string.create_account), { open(Register) }, Modifier.fillMaxWidth(), ButtonKind.Secondary)
    }
}

@Composable
private fun Member(user: User, points: Points?) {
    Column(Modifier.fillMaxWidth().padding(ParkyTheme.margin), Arrangement.spacedBy(4.dp)) {
        Text(user.name, Modifier.padding(top = 12.dp).semantics { heading() }, ParkyTheme.colors.title, style = MaterialTheme.typography.headlineMedium)
        Text(user.email, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
        points?.let { Text(pluralStringResource(R.plurals.points_balance, it.current, it.current, money(it.worth)), Modifier.padding(top = 6.dp), style = MaterialTheme.typography.titleMedium) }
    }
}
