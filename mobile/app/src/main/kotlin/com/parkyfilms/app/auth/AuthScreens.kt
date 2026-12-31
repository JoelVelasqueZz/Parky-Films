package com.parkyfilms.app.auth

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.common.FormState
import com.parkyfilms.app.common.FormViewModel
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.rememberFormFocus
import com.parkyfilms.app.common.resolve
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyField
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.ParkyTextButton
import com.parkyfilms.core.designsystem.component.ParkyTopBar
import com.parkyfilms.core.designsystem.component.PasswordField
import com.parkyfilms.core.designsystem.theme.ParkyTheme

/** La página de un formulario: título, campos y espacio para el teclado */
@Composable
fun FormPage(title: String, onBack: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().imePadding()) {
        ParkyTopBar(title, onBack, stringResource(R.string.back))
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = ParkyTheme.margin, vertical = 12.dp),
            Arrangement.spacedBy(12.dp),
            content = content,
        )
    }
}

@Composable
fun FormFailure(text: UiText?) {
    if (text != null) Notice(text.resolve(), kind = NoticeKind.Error)
}

/** Un campo ligado al formulario por su nombre */
@Composable
fun FormViewModel.Field(
    state: FormState,
    name: String,
    label: String,
    focus: Map<String, FocusRequester>,
    modifier: Modifier = Modifier,
    help: String? = null,
    keyboard: KeyboardType = KeyboardType.Text,
    capitalization: KeyboardCapitalization = KeyboardCapitalization.None,
    type: ContentType? = null,
    onDone: (() -> Unit)? = null,
    minLines: Int = 1,
    maxLength: Int = Int.MAX_VALUE,
) = ParkyField(
    state[name], { if (it.length <= maxLength) set(name, it) }, label,
    modifier.fillMaxWidth().focusRequester(focus.getValue(name)).semantics { type?.let { contentType = it } },
    state.errors[name]?.resolve(), help, keyboard, capitalization,
    if (onDone == null) if (minLines > 1) ImeAction.Default else ImeAction.Next else ImeAction.Done, onDone, singleLine = minLines == 1, minLines = minLines,
)

@Composable
fun FormViewModel.Password(state: FormState, name: String, label: String, focus: Map<String, FocusRequester>, new: Boolean, help: String? = null, onDone: (() -> Unit)? = null) = PasswordField(
    state[name], { set(name, it) }, label, stringResource(R.string.show_password), stringResource(R.string.hide_password),
    Modifier.fillMaxWidth().focusRequester(focus.getValue(name)).semantics { contentType = if (new) ContentType.NewPassword else ContentType.Password },
    state.errors[name]?.resolve(), help, if (onDone == null) ImeAction.Next else ImeAction.Done, onDone,
)

@Composable
fun LoginScreen(onBack: () -> Unit, onDone: () -> Unit, onRegister: () -> Unit, onForgot: () -> Unit, model: LoginViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val focus = rememberFormFocus(state, "email", "password")
    LaunchedEffect(state.done) { if (state.done) onDone() }
    FormPage(stringResource(R.string.sign_in), onBack) {
        FormFailure(state.failure)
        model.Field(state, "email", stringResource(R.string.email), focus, keyboard = KeyboardType.Email, type = ContentType.Username + ContentType.EmailAddress)
        model.Password(state, "password", stringResource(R.string.password), focus, new = false, onDone = model::signIn)
        ParkyTextButton(stringResource(R.string.forgot_password), onForgot, Modifier.align(Alignment.End))
        ParkyButton(stringResource(R.string.sign_in), model::signIn, Modifier.fillMaxWidth(), busy = state.busy, busyLabel = stringResource(R.string.working))
        GooglePart(model, state)
        ParkyTextButton(stringResource(R.string.go_register), onRegister, Modifier.fillMaxWidth())
    }
}

@Composable
fun RegisterScreen(onBack: () -> Unit, onDone: () -> Unit, onLegal: (privacy: Boolean) -> Unit, model: RegisterViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val focus = rememberFormFocus(state, "nombre", "email", "password", "aceptaTerminos", "mayorDe15")
    LaunchedEffect(state.done) { if (state.done) onDone() }
    FormPage(stringResource(R.string.create_account), onBack) {
        FormFailure(state.failure)
        model.Field(state, "nombre", stringResource(R.string.full_name), focus, capitalization = KeyboardCapitalization.Words, type = ContentType.PersonFullName)
        model.Field(state, "email", stringResource(R.string.email), focus, keyboard = KeyboardType.Email, type = ContentType.NewUsername + ContentType.EmailAddress)
        model.Password(state, "password", stringResource(R.string.password), focus, new = true, help = stringResource(R.string.password_help))
        Check(stringResource(R.string.accept_terms), state["aceptaTerminos"].isNotEmpty(), model::acceptTerms, Modifier.focusRequester(focus.getValue("aceptaTerminos")), state.errors["aceptaTerminos"]?.resolve())
        LegalLinks(onLegal)
        Check(stringResource(R.string.declare_age), state["mayorDe15"].isNotEmpty(), model::declareAge, Modifier.focusRequester(focus.getValue("mayorDe15")), state.errors["mayorDe15"]?.resolve())
        ParkyButton(stringResource(R.string.create_account), model::createAccount, Modifier.fillMaxWidth(), busy = state.busy, busyLabel = stringResource(R.string.working))
        GooglePart(model, state)
    }
}

@Composable
fun LegalLinks(onLegal: (privacy: Boolean) -> Unit, modifier: Modifier = Modifier) {
    FlowRow(modifier.padding(start = 24.dp)) {
        ParkyTextButton(stringResource(R.string.read_terms), { onLegal(false) })
        ParkyTextButton(stringResource(R.string.read_privacy), { onLegal(true) })
    }
}

/** Toda la línea se puede tocar, no solo la casilla */
@Composable
fun Check(text: String, checked: Boolean, onChange: (Boolean) -> Unit, modifier: Modifier = Modifier, error: String? = null) {
    Column(modifier.fillMaxWidth().toggleable(checked, role = Role.Checkbox, onValueChange = onChange).semantics { error?.let { error(it) } }) {
        Row(Modifier.heightIn(min = 48.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            Checkbox(checked, null)
            Text(text, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
        }
        error?.let { Text(it, Modifier.padding(start = 36.dp), MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
    }
}

@Composable
private fun GooglePart(model: GoogleFormViewModel, state: FormState) {
    val offered by model.offersGoogle.collectAsStateWithLifecycle()
    val passwordRemoved by model.passwordRemoved.collectAsStateWithLifecycle()
    val activity = LocalContext.current
    if (passwordRemoved) AlertDialog(
        onDismissRequest = model::confirmPasswordRemoved,
        title = { Text(stringResource(R.string.google_linked)) },
        text = { Text(stringResource(R.string.google_password_removed)) },
        confirmButton = { ParkyTextButton(stringResource(R.string.understood), model::confirmPasswordRemoved) },
    )
    if (!offered) return
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        HorizontalDivider(Modifier.weight(1f))
        Text(stringResource(R.string.or), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
        HorizontalDivider(Modifier.weight(1f))
    }
    OutlinedButton(
        { model.signInWithGoogle { askGoogle(activity, it) } },
        Modifier.fillMaxWidth().heightIn(min = 52.dp),
        enabled = !state.busy,
        shape = MaterialTheme.shapes.small,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
    ) {
        Image(painterResource(R.drawable.ic_google), null, Modifier.padding(end = 12.dp).size(20.dp))
        Text(stringResource(R.string.continue_with_google), color = MaterialTheme.colorScheme.onSurface, style = MaterialTheme.typography.labelLarge)
    }
}

@Composable
fun ForgotPasswordScreen(onBack: () -> Unit, model: ForgotPasswordViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val focus = rememberFormFocus(state, "email")
    FormPage(stringResource(R.string.recover_password), onBack) {
        if (state.done) {
            MessageState(ParkyIcon.Mail, stringResource(R.string.check_your_mail), stringResource(R.string.check_your_mail_help, state["email"].trim())) {
                ParkyButton(stringResource(R.string.back_to_sign_in), onBack)
            }
            return@FormPage
        }
        Text(stringResource(R.string.recover_intro), style = MaterialTheme.typography.bodyLarge)
        FormFailure(state.failure)
        model.Field(state, "email", stringResource(R.string.email), focus, keyboard = KeyboardType.Email, type = ContentType.EmailAddress, onDone = model::send)
        ParkyButton(stringResource(R.string.send_link), model::send, Modifier.fillMaxWidth(), busy = state.busy, busyLabel = stringResource(R.string.working))
    }
}
