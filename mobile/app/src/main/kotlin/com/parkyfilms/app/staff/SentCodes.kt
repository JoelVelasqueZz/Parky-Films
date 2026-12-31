package com.parkyfilms.app.staff

import java.time.LocalDateTime
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Los códigos que este teléfono envió y siguen sin respuesta, y cuándo. Vive más que la pantalla: salir a mitad de una
 * comprobación no debe hacer pasar por usada la entrada de quien está esperando.
 */
@Singleton
class SentCodes @Inject constructor() {
    private val sent = mutableMapOf<String, LocalDateTime>()

    /** Se anota antes de enviar. @return cuándo se envió antes, si quedó sin respuesta */
    fun sending(code: String, at: LocalDateTime): LocalDateTime? = sent.putIfAbsent(code, at)

    fun answered(code: String) { sent -= code }
}
