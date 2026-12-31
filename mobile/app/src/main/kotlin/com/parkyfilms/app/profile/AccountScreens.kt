package com.parkyfilms.app.profile

import android.Manifest
import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.auth.Field
import com.parkyfilms.app.auth.FormFailure
import com.parkyfilms.app.auth.FormPage
import com.parkyfilms.app.auth.Password
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.rememberFormFocus
import com.parkyfilms.app.tickets.Reminders
import com.parkyfilms.app.tickets.minutesText
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.model.DocumentType

@Composable
fun PersonalScreen(onBack: () -> Unit, model: PersonalViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val loaded by model.loaded.collectAsStateWithLifecycle()
    val type by model.documentType.collectAsStateWithLifecycle()
    val focus = rememberFormFocus(state, "nombre", "apellido", "email", "passwordActual", "telefono", "documento", "fechaNacimiento")
    FormPage(stringResource(R.string.personal_data), onBack) {
        when (val load = loaded) {
            Load.Loading -> Column(Modifier.loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(16.dp)) { repeat(6) { Skeleton(Modifier.fillMaxWidth().height(56.dp)) } }
            is Load.Failed -> FailureState(load.failure, model::refresh)
            is Load.Ready -> {
                Text(stringResource(R.string.personal_help), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                FormFailure(state.failure)
                model.Field(state, "nombre", stringResource(R.string.name), focus, capitalization = KeyboardCapitalization.Words, type = ContentType.PersonFullName)
                model.Field(state, "apellido", stringResource(R.string.last_name_optional), focus, capitalization = KeyboardCapitalization.Words, type = ContentType.PersonLastName)
                if (model.user?.hasPassword != false) {
                    model.Field(state, "email", stringResource(R.string.email), focus, keyboard = KeyboardType.Email, type = ContentType.EmailAddress)
                    if (model.changesEmail(state)) model.Password(state, "passwordActual", stringResource(R.string.password_for_email), focus, new = false)
                } else Column {
                    Text(state["email"], style = MaterialTheme.typography.bodyLarge)
                    Text(stringResource(R.string.email_needs_password), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                }
                model.Field(state, "telefono", stringResource(R.string.phone_optional), focus, keyboard = KeyboardType.Phone, type = ContentType.PhoneNumber)
                DocumentTypes(type, model::choose)
                model.Field(state, "documento", stringResource(R.string.document_optional), focus, keyboard = if (type == DocumentType.PASSPORT) KeyboardType.Text else KeyboardType.Number)
                model.Field(state, "fechaNacimiento", stringResource(R.string.birth_date_optional), focus, help = stringResource(R.string.birth_date_help), onDone = model::save)
                if (state.done) Notice(stringResource(R.string.saved))
                ParkyButton(stringResource(R.string.save), model::save, Modifier.fillMaxWidth(), busy = state.busy, busyLabel = stringResource(R.string.working))
            }
        }
    }
}

@Composable
fun DocumentTypes(selected: DocumentType, onChoose: (DocumentType) -> Unit) = FlowRow(Modifier.selectableGroup(), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp)) {
    for ((type, name) in listOf(DocumentType.CEDULA to R.string.cedula, DocumentType.RUC to R.string.ruc, DocumentType.PASSPORT to R.string.passport)) {
        FilterChip(selected == type, { onChoose(type) }, { Text(stringResource(name)) }, Modifier.heightIn(min = 48.dp))
    }
}

@Composable
fun PasswordScreen(onBack: () -> Unit, model: PasswordViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val focus = rememberFormFocus(state, "currentPassword", "newPassword")
    FormPage(stringResource(R.string.change_password), onBack) {
        if (state.done) {
            Notice(stringResource(R.string.password_changed_help), title = stringResource(R.string.password_changed))
            ParkyButton(stringResource(R.string.back), onBack, Modifier.fillMaxWidth())
            return@FormPage
        }
        Text(stringResource(R.string.change_password_help), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        FormFailure(state.failure)
        model.Password(state, "currentPassword", stringResource(R.string.current_password), focus, new = false)
        model.Password(state, "newPassword", stringResource(R.string.new_password), focus, new = true, help = stringResource(R.string.password_help), onDone = model::save)
        ParkyButton(stringResource(R.string.change_password), model::save, Modifier.fillMaxWidth(), busy = state.busy, busyLabel = stringResource(R.string.working))
    }
}

/** Al terminar, la sesión se cierra y el perfil queda como el de una visita */
@Composable
fun DeleteAccountScreen(onBack: () -> Unit, model: DeleteAccountViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val deletion by model.deletion.collectAsStateWithLifecycle()
    val focus = rememberFormFocus(state, "password", "confirmacion")
    LaunchedEffect(state.done) { if (state.done) onBack() }
    FormPage(stringResource(R.string.delete_account), onBack) {
        when (val terms = deletion) {
            Load.Loading -> Skeleton(Modifier.fillMaxWidth().height(240.dp).loadingRegion(stringResource(R.string.loading)))
            is Load.Failed -> FailureState(terms.failure, model::refresh)
            is Load.Ready -> {
                Notice(stringResource(R.string.delete_warning), kind = NoticeKind.Attention)
                SectionTitle(stringResource(R.string.delete_removed), Modifier.padding(top = 8.dp))
                for (line in terms.value.removed) Text(line, style = MaterialTheme.typography.bodyMedium)
                SectionTitle(stringResource(R.string.delete_kept), Modifier.padding(top = 8.dp))
                for (line in terms.value.kept) Text(line, style = MaterialTheme.typography.bodyMedium)
                FormFailure(state.failure)
                if (model.asksPassword) model.Password(state, "password", stringResource(R.string.password), focus, new = false, onDone = {})
                else model.Field(state, "confirmacion", stringResource(R.string.delete_word), focus, capitalization = KeyboardCapitalization.Characters, onDone = {})
                ParkyButton(stringResource(R.string.delete_confirm), model::delete, Modifier.fillMaxWidth(), ButtonKind.Danger, busy = state.busy, busyLabel = stringResource(R.string.working))
            }
        }
    }
}

@Composable
fun ReminderScreen(onBack: () -> Unit, model: ReminderViewModel = hiltViewModel()) {
    val minutes by model.minutes.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var allowed by remember { mutableStateOf(model.allowed) }
    LifecycleResumeEffect(Unit) { allowed = model.allowed; onPauseOrDispose {} }
    val settings = { context.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)) }
    // Si la persona ya dijo que no, Android ni pregunta: queda ir a sus ajustes
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted -> allowed = model.allowed; if (!granted) settings() }
    FormPage(stringResource(R.string.reminders), onBack) {
        if (!allowed && minutes != 0) Notice(stringResource(R.string.reminders_blocked), kind = NoticeKind.Attention) {
            ParkyTextButton(stringResource(R.string.reminders_allow), { if (Build.VERSION.SDK_INT >= 33) ask.launch(Manifest.permission.POST_NOTIFICATIONS) else settings() }, Modifier.offset(x = (-12).dp))
        }
        SectionTitle(stringResource(R.string.reminders_question))
        Column(Modifier.selectableGroup()) {
            for (choice in Reminders.CHOICES + 0) Row(
                Modifier.fillMaxWidth().selectable(minutes == choice, role = Role.RadioButton) { model.choose(choice) }.heightIn(min = 56.dp),
                Arrangement.spacedBy(12.dp),
                Alignment.CenterVertically,
            ) {
                RadioButton(minutes == choice, null)
                Text(if (choice == 0) stringResource(R.string.reminder_never) else stringResource(R.string.reminder_before, minutesText(choice)), style = MaterialTheme.typography.bodyLarge)
            }
        }
        Text(stringResource(R.string.reminders_help), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
}
