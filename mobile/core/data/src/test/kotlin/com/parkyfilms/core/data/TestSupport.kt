package com.parkyfilms.core.data

import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.network.createParkyApi
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.TokenCipher
import com.parkyfilms.core.model.User
import java.io.File
import java.util.UUID
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import mockwebserver3.MockResponse
import mockwebserver3.MockWebServer

fun fixture(name: String): String =
    checkNotNull(object {}.javaClass.getResourceAsStream("/$name.json")) { "Falta $name.json" }.bufferedReader().readText()

fun json(body: String, status: Int = 200): MockResponse =
    MockResponse.Builder().code(status).addHeader("content-type", "application/json").body(body).build()

fun MockWebServer.api(session: SessionStore): ParkyApi = createParkyApi(url("/").toString().trimEnd('/'), session)

/** Cifrado de mentira, pero reversible y distinto del original */
object ReversingCipher : TokenCipher {
    override fun encrypt(text: String) = text.reversed()
    override fun decrypt(text: String) = text.reversed()
}

fun tempFile(): File = File(System.getProperty("java.io.tmpdir"), "parky-${UUID.randomUUID()}.preferences_pb").apply { deleteOnExit() }

fun testScope() = CoroutineScope(Dispatchers.IO + SupervisorJob())

val ANA = User(id = 7, name = "Ana Vera", email = "ana@cine.test")
