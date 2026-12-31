package com.parkyfilms.core.data

import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.TokenCipher
import com.parkyfilms.core.data.session.dataStoreIn
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SessionStoreTest {
    @Test fun `la sesión sigue ahí al volver a abrir la app`() = runBlocking {
        val file = tempFile()
        val first = testScope()
        SessionStore(dataStoreIn(file, first), ReversingCipher, first).signIn(ANA, "secreto-123")
        first.cancel(); delay(200)
        val again = SessionStore(dataStoreIn(file, testScope()), ReversingCipher, testScope())
        assertEquals(SessionState.SignedIn(ANA, "secreto-123"), again.current())
    }

    @Test fun `el token no se guarda legible`() = runBlocking {
        val file = tempFile()
        SessionStore(dataStoreIn(file, testScope()), ReversingCipher, testScope()).signIn(ANA, "secreto-123")
        assertTrue(file.length() > 0)
        assertFalse(file.readBytes().toString(Charsets.ISO_8859_1).contains("secreto-123"))
    }

    @Test fun `si la clave del teléfono ya no sirve, pide entrar otra vez`() = runBlocking {
        val file = tempFile()
        val first = testScope()
        SessionStore(dataStoreIn(file, first), ReversingCipher, first).signIn(ANA, "secreto-123")
        first.cancel(); delay(200)
        val broken = object : TokenCipher {
            override fun encrypt(text: String) = text
            override fun decrypt(text: String): String = error("clave invalidada")
        }
        assertEquals(SessionState.SignedOut(), SessionStore(dataStoreIn(file, testScope()), broken, testScope()).current())
    }

    @Test fun `cerrar sesión borra todo`() = runBlocking {
        val store = SessionStore(dataStoreIn(tempFile(), testScope()), ReversingCipher, testScope())
        store.signIn(ANA, "secreto-123")
        store.signOut()
        assertEquals(SessionState.SignedOut(), store.current())
    }
}
