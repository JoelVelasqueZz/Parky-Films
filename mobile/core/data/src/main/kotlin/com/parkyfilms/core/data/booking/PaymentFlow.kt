package com.parkyfilms.core.data.booking

import com.parkyfilms.core.data.network.ApiException
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.network.ParkyJson
import com.parkyfilms.core.data.network.toFailure
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.data.storage.DocumentDao
import com.parkyfilms.core.data.storage.read
import com.parkyfilms.core.data.storage.write
import com.parkyfilms.core.model.Payment
import com.parkyfilms.core.model.PaymentRequest
import com.parkyfilms.core.model.PaymentState
import java.io.IOException
import java.security.MessageDigest
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable

sealed interface PaymentOutcome {
    data class Approved(val payment: Payment) : PaymentOutcome

    /** Seguro que no se cobró. [Failure.Offline]: el servidor nunca llegó a recibirlo */
    data class NotCharged(val failure: Failure?) : PaymentOutcome

    /** Aún no se sabe: hay que volver a preguntar, nunca volver a pagar */
    data object Unconfirmed : PaymentOutcome
}

/**
 * Un intento de pago de principio a fin. Su clave se guarda antes de enviarlo: si la conexión se corta
 * o la app se cierra, se pregunta al servidor qué pasó en vez de cobrar otra vez.
 */
@Singleton
class PaymentFlow @Inject constructor(private val api: ParkyApi, private val documents: DocumentDao, private val session: SessionStore, scope: CoroutineScope) {
    private val unresolved = MutableStateFlow(false)
    /** La persona que entró tiene un cobro del que no se sabe el resultado */
    val pending: StateFlow<Boolean> = unresolved.asStateFlow()

    init {
        scope.launch { session.state.map { it.user?.id }.distinctUntilChanged().collect { unresolved.value = isPending() } }
    }

    /** [content] es una huella de la compra: sirve para reconocerla sin guardar los datos de nadie */
    @Serializable
    private data class Attempt(val key: String, val content: String, val pending: Boolean)

    suspend fun isPending(): Boolean = attempt()?.pending == true

    /** Repetir la misma compra después de un corte usa la misma clave */
    suspend fun pay(request: PaymentRequest): PaymentOutcome {
        val content = fingerprint(request)
        val key = attempt()?.takeIf { it.content == content }?.key ?: UUID.randomUUID().toString()
        save(Attempt(key, content, pending = true))
        val payment = try {
            api.pay(request.copy(key = key))
        } catch (e: IOException) {
            val failure = e.toFailure()
            // El servidor contestó que no. Lo demás es no saber si llegó a cobrar
            if (failure is Failure.Rejected) return notCharged(failure)
            null
        }
        return if (payment == null || payment.state == PaymentState.PROCESSING) ask(key) else settle(payment)
    }

    /** Qué pasó con el intento que quedó pendiente, o `null` si no había */
    suspend fun resume(): PaymentOutcome? = attempt()?.takeIf { it.pending }?.let { ask(it.key) }

    /** Ya se mostró el resultado */
    suspend fun finish() {
        name?.let { documents.delete(it) }
        unresolved.value = false
    }

    private suspend fun ask(key: String): PaymentOutcome {
        var missing = 0
        repeat(CHECKS) { i ->
            try {
                val payment = api.payment(key)
                if (payment.state != PaymentState.PROCESSING) return settle(payment)
            } catch (e: IOException) {
                // Se confirma una vez más: la petición podía seguir en camino
                if (e is ApiException && e.status == 404 && ++missing == 2) {
                    attempt()?.let { save(it.copy(pending = false)) }
                    return PaymentOutcome.NotCharged(Failure.Offline)
                }
            }
            if (i < CHECKS - 1) delay(WAIT)
        }
        return PaymentOutcome.Unconfirmed
    }

    private suspend fun settle(payment: Payment): PaymentOutcome = when (payment.state) {
        PaymentState.APPROVED -> PaymentOutcome.Approved(payment)
        PaymentState.PROCESSING -> PaymentOutcome.Unconfirmed
        else -> notCharged(payment.reason?.let { Failure.Rejected(it) })
    }

    private suspend fun notCharged(failure: Failure?): PaymentOutcome {
        finish()
        return PaymentOutcome.NotCharged(failure)
    }

    /** Cada cuenta tiene el suyo: otra persona puede entrar en el mismo teléfono antes de que se resuelva */
    private val name: String? get() = session.state.value.user?.let { "payment-${it.id}" }

    private suspend fun attempt(): Attempt? = name?.let { documents.read(it) }

    private suspend fun save(attempt: Attempt) {
        documents.write(checkNotNull(name) { "Sin sesión no hay a quién cobrar" }, attempt)
        unresolved.value = attempt.pending
    }

    private fun fingerprint(request: PaymentRequest): String {
        val text = ParkyJson.encodeToString(PaymentRequest.serializer(), request.copy(key = ""))
        return MessageDigest.getInstance("SHA-256").digest(text.toByteArray()).joinToString("") { "%02x".format(it) }
    }

    private companion object {
        const val CHECKS = 10
        const val WAIT = 3000L
    }
}
