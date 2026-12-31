@file:UseSerializers(DateSerializer::class)

package com.parkyfilms.core.model

import java.time.LocalDate
import java.time.YearMonth
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.UseSerializers

@Serializable
data class User(
    val id: Int,
    @SerialName("nombre") val name: String,
    val email: String,
    val role: String = "cliente",
    @SerialName("tienePassword") val hasPassword: Boolean = true,
    val oauthProvider: String? = null,
) {
    /** Muestra el modo empleado. El permiso lo comprueba el servidor en cada acción */
    val staff: Boolean get() = role == "empleado" || role == "admin"
}

@Serializable
data class SessionResponse(
    val user: User,
    val token: String,
    /** Al enlazar Google con una cuenta que ya existía, su contraseña deja de servir */
    @SerialName("contrasenaAnulada") val passwordRemoved: Boolean = false,
)

@Serializable
data class Verified(val user: User)

@Serializable
data class LoginRequest(val email: String, val password: String, @SerialName("recordar") val remember: Boolean)

@Serializable
data class RegisterRequest(
    @SerialName("nombre") val name: String,
    val email: String,
    val password: String,
    @SerialName("confirmarPassword") val passwordAgain: String,
    @SerialName("aceptaTerminos") val acceptsTerms: Boolean,
    @SerialName("mayorDe15") val over15: Boolean,
    @SerialName("recordar") val remember: Boolean,
)

@Serializable
data class GoogleNonce(val nonce: String, val clientId: String)

@Serializable
data class GoogleToken(val idToken: String)

@Serializable
data class Providers(val google: Boolean = false)

@Serializable
data class EmailRequest(val email: String)

@Serializable
data class Deletion(
    @SerialName("borrado") val removed: List<String> = emptyList(),
    @SerialName("queda") val kept: List<String> = emptyList(),
)

@Serializable
data class Account(
    @SerialName("apellido") val lastName: String? = null,
    @SerialName("telefono") val phone: String? = null,
    @SerialName("documentoTipo") val documentType: DocumentType? = null,
    @SerialName("documento") val document: String? = null,
    @SerialName("fechaNacimiento") val birthDate: LocalDate? = null,
    @SerialName("preferencias") val tastes: Tastes = Tastes(),
    @SerialName("permisos") val permissions: Permissions = Permissions(),
    @SerialName("tarjetas") val cards: List<SavedCard> = emptyList(),
    @SerialName("facturacion") val billing: Billing? = null,
    @SerialName("terminosAceptados") val termsAccepted: Boolean = false,
    @SerialName("eliminacion") val deletion: Deletion = Deletion(),
)

/** Lo que la persona dijo que le gusta. El servidor lo usa para «Elegidas para ti» */
@Serializable
data class Tastes(
    @SerialName("generos") val genres: List<String> = emptyList(),
    @SerialName("formato") val format: String? = null,
)

@Serializable
data class Permissions(
    @SerialName("promociones") val promotions: Boolean = false,
    @SerialName("recomendaciones") val recommendations: Boolean = false,
)

/** Solo lleva lo que cambió: lo demás pudo cambiar en la web. Un formato vacío quita el elegido */
@Serializable
data class PreferencesUpdate(
    @SerialName("generos") val genres: List<String>? = null,
    @SerialName("formato") val format: String? = null,
    @SerialName("promociones") val promotions: Boolean? = null,
    @SerialName("recomendaciones") val recommendations: Boolean? = null,
)

/** Una tarjeta de prueba. Nunca se pide ni se guarda el número completo */
@Serializable
data class SavedCard(
    val id: Int,
    @SerialName("marca") val brand: String,
    @SerialName("ultimos4") val last4: String,
    @SerialName("mes") val month: Int,
    @SerialName("anio") val year: Int,
) {
    /** Sirve hasta el último día del mes que dice */
    fun expired(today: LocalDate): Boolean = YearMonth.of(year, month) < YearMonth.from(today)
}

@Serializable
data class NewCard(
    @SerialName("marca") val brand: String,
    @SerialName("ultimos4") val last4: String,
    @SerialName("mes") val month: Int,
    @SerialName("anio") val year: Int,
)

/** Sin datos, las facturas vuelven a «Consumidor final» */
@Serializable
data class BillingUpdate(
    @SerialName("documentoTipo") val documentType: DocumentType? = null,
    @SerialName("documento") val document: String? = null,
    @SerialName("nombre") val name: String? = null,
    @SerialName("direccion") val address: String? = null,
)

/** Un texto vacío borra el dato */
@Serializable
data class AccountUpdate(
    @SerialName("apellido") val lastName: String,
    @SerialName("telefono") val phone: String,
    @SerialName("documentoTipo") val documentType: String,
    @SerialName("documento") val document: String,
    @SerialName("fechaNacimiento") val birthDate: String,
)

@Serializable
data class UserUpdate(
    @SerialName("nombre") val name: String? = null,
    val email: String? = null,
    @SerialName("passwordActual") val currentPassword: String? = null,
)

@Serializable
data class PasswordChange(
    val currentPassword: String,
    val newPassword: String,
    val confirmNewPassword: String,
)

@Serializable
data class TermsAcceptance(
    val version: String,
    // Sin valor por defecto: el conversor no envía lo que coincide con él
    @SerialName("aceptaTerminos") val acceptsTerms: Boolean,
    @SerialName("mayorDe15") val over15: Boolean,
)

@Serializable
data class DeleteAccountRequest(val password: String? = null, @SerialName("confirmacion") val confirmation: String? = null)

@Serializable
data class LegalSection(
    @SerialName("titulo") val title: String,
    @SerialName("parrafos") val paragraphs: List<String>,
)

@Serializable
data class LegalText(
    @SerialName("titulo") val title: String,
    @SerialName("secciones") val sections: List<LegalSection>,
)

@Serializable
data class Legal(
    val version: String,
    @SerialName("edad") val ageStatement: String,
    @SerialName("terminos") val terms: LegalText,
    @SerialName("privacidad") val privacy: LegalText,
)

@Serializable
enum class SupportReason {
    @SerialName("consulta") QUESTION,
    @SerialName("acceso") ACCESS,
    @SerialName("rectificacion") CORRECTION,
    @SerialName("eliminacion") DELETION,
    @SerialName("otro") OTHER,
}

@Serializable
data class SupportRequest(
    @SerialName("nombre") val name: String,
    @SerialName("correo") val email: String,
    @SerialName("motivo") val reason: SupportReason,
    @SerialName("mensaje") val message: String,
)

/** Algo que la persona escribió a soporte, con su respuesta si ya la hay */
@Serializable
data class SupportCase(
    val id: Int,
    @SerialName("motivo") val reason: SupportReason,
    @SerialName("mensaje") val message: String,
    @SerialName("respuesta") val answer: String? = null,
)
