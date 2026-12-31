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
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.navigation.LegalText
import com.parkyfilms.app.navigation.Login
import com.parkyfilms.app.navigation.Register
import com.parkyfilms.app.navigation.Route
import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.designsystem.component.ButtonKind
import com.parkyfilms.core.designsystem.component.LinkRow
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.model.User

@Composable
fun ProfileScreen(open: (Route) -> Unit, padding: PaddingValues, model: ProfileViewModel = hiltViewModel()) {
    val session by model.session.collectAsStateWithLifecycle()
    if (session == SessionState.Loading) return
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).statusBarsPadding().padding(bottom = padding.calculateBottomPadding() + 24.dp)) {
        val user = session.user
        if (user == null) Visitor(open) else Member(user)
        HorizontalDivider(Modifier.padding(horizontal = ParkyTheme.margin, vertical = 8.dp), color = MaterialTheme.colorScheme.outlineVariant)
        LinkRow(stringResource(R.string.terms), { open(LegalText(privacy = false)) }, icon = ParkyIcon.Document)
        LinkRow(stringResource(R.string.privacy_policy), { open(LegalText(privacy = true)) }, icon = ParkyIcon.Lock)
        if (user != null) LinkRow(stringResource(R.string.sign_out), model::signOut, icon = ParkyIcon.Exit)
    }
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
private fun Member(user: User) {
    Column(Modifier.fillMaxWidth().padding(ParkyTheme.margin), Arrangement.spacedBy(4.dp)) {
        Text(user.name, Modifier.padding(top = 12.dp).semantics { heading() }, ParkyTheme.colors.title, style = MaterialTheme.typography.headlineMedium)
        Text(user.email, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
    }
}
