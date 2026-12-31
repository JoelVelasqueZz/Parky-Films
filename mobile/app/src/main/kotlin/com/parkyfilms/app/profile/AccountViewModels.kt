package com.parkyfilms.app.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.common.FormState
import com.parkyfilms.app.common.FormViewModel
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.checkEmail
import com.parkyfilms.app.common.checkName
import com.parkyfilms.app.common.checkNewPassword
import com.parkyfilms.app.common.checkPhone
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.parseDate
import com.parkyfilms.app.common.problems
import com.parkyfilms.app.common.value
import com.parkyfilms.app.common.writeDate
import com.parkyfilms.app.tickets.Reminders
import com.parkyfilms.core.data.booking.PaymentFlow
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.model.AccountUpdate
import com.parkyfilms.core.model.DeleteAccountRequest
import com.parkyfilms.core.model.Deletion
import com.parkyfilms.core.model.DocumentType
import com.parkyfilms.core.model.PasswordChange
import com.parkyfilms.core.model.UserUpdate
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

private const val WRONG_PASSWORD = "WRONG_PASSWORD"

@HiltViewModel
class PersonalViewModel @Inject constructor(private val api: ParkyApi, private val session: SessionStore) :
    FormViewModel(listOf("nombre", "email", "passwordActual", "apellido", "telefono", "documento", "fechaNacimiento").associateWith { "" }) {
    private val status = MutableStateFlow<Load<Unit>>(Load.Loading)
    val loaded = status.asStateFlow()

    private val type = MutableStateFlow(DocumentType.CEDULA)
    val documentType = type.asStateFlow()

    /** Lo que ya está guardado: solo se envía si cambia */
    private var saved: AccountUpdate? = null

    val user get() = session.state.value.user

    init { refresh() }

    fun refresh() {
        status.value = Load.Loading
        viewModelScope.launch {
            val user = session.current().user ?: return@launch
            val result = load { api.account() }
            result.value?.let { account ->
                type.value = account.documentType ?: DocumentType.CEDULA
                mutable.update {
                    it.copy(
                        values = mapOf(
                            "nombre" to user.name, "email" to user.email, "passwordActual" to "",
                            "apellido" to account.lastName.orEmpty(), "telefono" to account.phone.orEmpty(), "documento" to account.document.orEmpty(),
                            "fechaNacimiento" to account.birthDate?.let(::writeDate).orEmpty(),
                        ),
                    )
                }
                saved = mutable.value.toUpdate()
            }
            status.value = if (result is Load.Failed) result else Load.Ready(Unit)
        }
    }

    fun choose(documentType: DocumentType) { type.value = documentType }

    fun changesEmail(form: FormState): Boolean = !form["email"].trim().equals(user?.email, ignoreCase = true)

    fun save() = submit({
        problems(
            "nombre" to checkName(it["nombre"]),
            "email" to checkEmail(it["email"]),
            "passwordActual" to UiText.Res(R.string.check_current_password).takeIf { _ -> changesEmail(it) && it["passwordActual"].isEmpty() },
            "telefono" to checkPhone(it["telefono"]),
            "fechaNacimiento" to UiText.Res(R.string.check_date).takeIf { _ -> it["fechaNacimiento"].isNotBlank() && parseDate(it["fechaNacimiento"]) == null },
        )
    }) { form ->
        val newEmail = changesEmail(form)
        if (newEmail || form["nombre"].trim() != user?.name) {
            val email = form["email"].trim().takeIf { newEmail }
            session.update(api.updateUser(user!!.id, UserUpdate(form["nombre"].trim(), email, email?.let { form["passwordActual"] })))
            mutable.update { it.copy(values = it.values + ("passwordActual" to "")) }
        }
        val update = form.toUpdate()
        if (update != saved) {
            api.updateAccount(update)
            saved = update
        }
        true
    }

    override fun fieldOf(code: String?) = "passwordActual".takeIf { code == WRONG_PASSWORD }

    private fun FormState.toUpdate(): AccountUpdate {
        val document = this["documento"].trim()
        val id = when (type.value) { DocumentType.CEDULA -> "cedula"; DocumentType.RUC -> "ruc"; DocumentType.PASSPORT -> "pasaporte" }
        return AccountUpdate(this["apellido"].trim(), this["telefono"].trim(), if (document.isEmpty()) "" else id, document, parseDate(this["fechaNacimiento"])?.toString().orEmpty())
    }
}

@HiltViewModel
class PasswordViewModel @Inject constructor(private val api: ParkyApi) : FormViewModel(mapOf("currentPassword" to "", "newPassword" to "")) {
    fun save() = submit({
        problems(
            "currentPassword" to UiText.Res(R.string.check_current_password).takeIf { _ -> it["currentPassword"].isEmpty() },
            "newPassword" to checkNewPassword(it["newPassword"]),
        )
    }) {
        api.changePassword(PasswordChange(it["currentPassword"], it["newPassword"], it["newPassword"]))
        true
    }

    override fun fieldOf(code: String?) = "currentPassword".takeIf { code == WRONG_PASSWORD }
}

@HiltViewModel
class DeleteAccountViewModel @Inject constructor(private val api: ParkyApi, private val session: SessionStore, private val payments: PaymentFlow) :
    FormViewModel(mapOf("password" to "", "confirmacion" to "")) {
    /** Una cuenta que solo entra con Google no tiene contraseña que pedir: escribe una palabra */
    val asksPassword: Boolean = session.state.value.user?.hasPassword != false

    private val terms = MutableStateFlow<Load<Deletion>>(Load.Loading)
    val deletion = terms.asStateFlow()

    init { refresh() }

    fun refresh() {
        terms.value = Load.Loading
        viewModelScope.launch { terms.value = load { api.account().deletion } }
    }

    fun delete() = submit({
        if (asksPassword) problems("password" to UiText.Res(R.string.check_password_empty).takeIf { _ -> it["password"].isEmpty() })
        else problems("confirmacion" to UiText.Res(R.string.check_word).takeIf { _ -> !it["confirmacion"].trim().equals(WORD, ignoreCase = true) })
    }) {
        api.deleteAccount(if (asksPassword) DeleteAccountRequest(password = it["password"]) else DeleteAccountRequest(confirmation = WORD))
        payments.finish()
        session.signOut()
        true
    }

    override fun fieldOf(code: String?) = "password".takeIf { code == WRONG_PASSWORD }

    private companion object {
        const val WORD = "ELIMINAR"
    }
}

@HiltViewModel
class ReminderViewModel @Inject constructor(private val reminders: Reminders) : ViewModel() {
    /** Cero es «no avisarme»; `null`, que aún no se lee */
    val minutes = reminders.minutes.map { it ?: 0 }.stateIn(viewModelScope, SharingStarted.Eagerly, null)
    val allowed: Boolean get() = reminders.allowed

    fun choose(minutes: Int) { viewModelScope.launch { reminders.setMinutes(minutes) } }
}
