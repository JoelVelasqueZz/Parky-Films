package com.parkyfilms.core.data.network

import java.io.IOException
import java.net.ConnectException
import java.net.UnknownHostException

/** El servidor respondió, pero no con lo pedido */
class ApiException(
    val status: Int,
    val code: String?,
    override val message: String?,
    val fields: Map<String, String> = emptyMap(),
) : IOException(message)

/** Respondió algo que no es de la API, como la página de entrada de una wifi pública */
class UnreadableException(cause: Throwable) : IOException(cause)

private val CLOSES_SESSION = setOf("NO_TOKEN", "INVALID_TOKEN", "SESSION_CLOSED")

/** Los demás 401 son datos equivocados, como una contraseña mal escrita: la sesión sigue */
val ApiException.sessionClosed: Boolean get() = status == 401 && code in CLOSES_SESSION

/** Qué salió mal, en los términos en que se le puede contar a la persona */
sealed interface Failure {
    /** No hubo respuesta */
    data object Offline : Failure

    /** El servidor falló: su detalle no ayuda a nadie fuera de él */
    data object Server : Failure

    /** El servidor dijo que no, y su motivo ya está escrito para la persona */
    data class Rejected(
        val message: String,
        val code: String? = null,
        val fields: Map<String, String> = emptyMap(),
        val sessionClosed: Boolean = false,
    ) : Failure
}

/** Seguro que el envío no salió del teléfono. En cualquier otro corte pudo llegar */
val Throwable.neverSent: Boolean get() = this is ConnectException || this is UnknownHostException

fun Throwable.toFailure(): Failure = when (this) {
    is ApiException -> {
        val text = message
        if (status >= 500 && code != "PAYMENT_NO_RESPONSE" || text.isNullOrBlank()) Failure.Server
        else Failure.Rejected(text, code, fields, sessionClosed)
    }
    is UnreadableException -> Failure.Server
    is IOException -> Failure.Offline
    else -> throw this
}
