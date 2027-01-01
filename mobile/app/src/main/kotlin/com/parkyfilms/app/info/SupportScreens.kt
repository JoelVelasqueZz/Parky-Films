package com.parkyfilms.app.info

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.stringArrayResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.collapse
import androidx.compose.ui.semantics.expand
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.BuildConfig
import com.parkyfilms.app.R
import com.parkyfilms.app.auth.Field
import com.parkyfilms.app.auth.FormFailure
import com.parkyfilms.app.auth.FormPage
import com.parkyfilms.app.common.FormViewModel
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.checkEmail
import com.parkyfilms.app.common.checkName
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.problems
import com.parkyfilms.app.common.rememberFormFocus
import com.parkyfilms.app.common.value
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyChip
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.model.SupportCase
import com.parkyfilms.core.model.SupportReason
import com.parkyfilms.core.model.SupportRequest
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChangedBy
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

@HiltViewModel
class SupportViewModel @Inject constructor(private val api: ParkyApi, private val session: SessionStore) :
    FormViewModel(mapOf("nombre" to "", "correo" to "", "mensaje" to "")) {
    private val chosen = MutableStateFlow(SupportReason.QUESTION)
    val reason = chosen.asStateFlow()

    private val cases = MutableStateFlow<List<SupportCase>>(emptyList())
    val requests = cases.asStateFlow()

    /** Sin cuenta no hay dónde leer la respuesta aquí */
    private val signed = MutableStateFlow(false)
    val signedIn = signed.asStateFlow()

    init {
        viewModelScope.launch {
            session.state.map { it.user }.distinctUntilChangedBy { it?.id }.collect { user ->
                mutable.update { it.copy(values = it.values + mapOf("nombre" to user?.name.orEmpty(), "correo" to user?.email.orEmpty())) }
                signed.value = user != null
                cases.value = emptyList()
                if (user != null) refresh()
            }
        }
    }

    fun choose(reason: SupportReason) { chosen.value = reason }

    fun send() = submit({
        problems(
            "nombre" to checkName(it["nombre"]),
            "correo" to checkEmail(it["correo"]),
            "mensaje" to UiText.Res(R.string.check_message).takeIf { _ -> it["mensaje"].trim().length !in 10..2000 },
        )
    }) { form ->
        api.support(SupportRequest(form["nombre"].trim(), form["correo"].trim(), chosen.value, form["mensaje"].trim()))
        // Lo enviado sale del formulario: un segundo toque no lo manda otra vez
        mutable.update { it.copy(values = it.values + ("mensaje" to "")) }
        if (session.state.value.user != null) refresh()
        true
    }

    /** Si falla, el formulario sirve igual */
    private suspend fun refresh() { load { api.supportRequests() }.value?.let { cases.value = it } }
}

private val SupportReason.text: Int
    get() = when (this) {
        SupportReason.QUESTION -> R.string.reason_question
        SupportReason.ACCESS -> R.string.reason_access
        SupportReason.CORRECTION -> R.string.reason_correction
        SupportReason.DELETION -> R.string.reason_deletion
        SupportReason.OTHER -> R.string.reason_other
    }

@Composable
fun SupportScreen(onBack: () -> Unit, model: SupportViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val reason by model.reason.collectAsStateWithLifecycle()
    val requests by model.requests.collectAsStateWithLifecycle()
    val signedIn by model.signedIn.collectAsStateWithLifecycle()
    val focus = rememberFormFocus(state, "nombre", "correo", "mensaje")
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    FormPage(stringResource(R.string.support), onBack) {
        Text(stringResource(if (signedIn) R.string.support_help else R.string.support_help_visitor), color = muted, style = MaterialTheme.typography.bodyMedium)
        FormFailure(state.failure)
        model.Field(state, "nombre", stringResource(R.string.name), focus, capitalization = KeyboardCapitalization.Words, type = ContentType.PersonFullName)
        model.Field(state, "correo", stringResource(R.string.email), focus, keyboard = KeyboardType.Email, type = ContentType.EmailAddress)
        Text(stringResource(R.string.support_reason), style = MaterialTheme.typography.titleSmall)
        FlowRow(Modifier.selectableGroup(), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp)) {
            for (option in SupportReason.entries) ParkyChip(stringResource(option.text), option == reason, { model.choose(option) })
        }
        model.Field(state, "mensaje", stringResource(R.string.message), focus, capitalization = KeyboardCapitalization.Sentences, minLines = 4)
        if (state.done) Notice(stringResource(R.string.support_sent))
        ParkyButton(stringResource(R.string.send), model::send, Modifier.fillMaxWidth(), busy = state.busy, busyLabel = stringResource(R.string.working))
        if (requests.isNotEmpty()) SectionTitle(stringResource(R.string.your_requests), Modifier.padding(top = 16.dp))
        for (request in requests) Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(stringResource(request.reason.text), style = MaterialTheme.typography.titleSmall)
            Text(request.message, style = MaterialTheme.typography.bodyMedium)
            Text(request.answer?.let { stringResource(R.string.request_answer, it) } ?: stringResource(R.string.request_waiting), color = muted, style = MaterialTheme.typography.bodyMedium)
            HorizontalDivider(Modifier.padding(top = 8.dp), color = MaterialTheme.colorScheme.outlineVariant)
        }
    }
}

@Composable
fun QuestionsScreen(onBack: () -> Unit, onSupport: () -> Unit) {
    val titles = stringArrayResource(R.array.question_titles)
    val answers = stringArrayResource(R.array.question_answers)
    var open by rememberSaveable { mutableStateOf<Int?>(null) }
    FormPage(stringResource(R.string.questions), onBack) {
        Column {
            titles.zip(answers).forEachIndexed { i, (title, answer) ->
                Question(title, answer, open == i) { open = if (open == i) null else i }
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            }
        }
        if (BuildConfig.DEMO) {
            Text(stringResource(R.string.demo_questions), Modifier.padding(top = 8.dp), MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            return@FormPage
        }
        SectionTitle(stringResource(R.string.no_answer_here), Modifier.padding(top = 16.dp))
        ParkyButton(stringResource(R.string.write_support), onSupport, Modifier.fillMaxWidth(), ButtonKind.Secondary)
    }
}

@Composable
private fun Question(title: String, answer: String, open: Boolean, onToggle: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onToggle)
            .semantics(mergeDescendants = true) { if (open) collapse { onToggle(); true } else expand { onToggle(); true } }
            .padding(vertical = 14.dp),
    ) {
        Row(Modifier.heightIn(min = 28.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Text(title, Modifier.weight(1f), ParkyTheme.colors.title, style = MaterialTheme.typography.titleMedium)
            ParkyIcon(ParkyIcon.Down, Modifier.size(18.dp).rotate(if (open) 180f else 0f))
        }
        AnimatedVisibility(open) { Text(answer, Modifier.padding(top = 8.dp, end = 30.dp), style = MaterialTheme.typography.bodyLarge) }
    }
}
