package com.parkyfilms.core.data.session

import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.PreferenceDataStoreFactory
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import com.parkyfilms.core.data.network.ParkyJson
import com.parkyfilms.core.model.User
import java.io.File
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

sealed interface SessionState {
    /** Aún no se lee lo guardado */
    data object Loading : SessionState

    /** [expired]: la cerró el servidor, no la persona */
    data class SignedOut(val expired: Boolean = false) : SessionState

    data class SignedIn(val user: User, val token: String) : SessionState {
        override fun toString() = "SignedIn(${user.id})"
    }
}

val SessionState.user: User? get() = (this as? SessionState.SignedIn)?.user

fun dataStoreIn(file: File, scope: CoroutineScope): DataStore<Preferences> =
    PreferenceDataStoreFactory.create(scope = scope) { file }

/** La sesión abierta. El token se guarda cifrado y nunca se escribe en un registro */
class SessionStore(
    private val store: DataStore<Preferences>,
    private val cipher: TokenCipher,
    scope: CoroutineScope,
) {
    private val mutable = MutableStateFlow<SessionState>(SessionState.Loading)
    val state: StateFlow<SessionState> = mutable.asStateFlow()
    private val lock = Mutex()

    init {
        scope.launch { lock.withLock { if (mutable.value == SessionState.Loading) mutable.value = read() } }
    }

    /** El estado, ya leído */
    suspend fun current(): SessionState = state.first { it != SessionState.Loading }

    suspend fun signIn(user: User, token: String) = lock.withLock {
        store.edit {
            it[USER] = ParkyJson.encodeToString(user)
            it[TOKEN] = cipher.encrypt(token)
        }
        mutable.value = SessionState.SignedIn(user, token)
    }

    /** Cambiaron los datos de la persona, no la sesión. Los de otra cuenta llegaron tarde y se ignoran */
    suspend fun update(user: User) = lock.withLock {
        val signedIn = (mutable.value as? SessionState.SignedIn)?.takeIf { it.user.id == user.id } ?: return@withLock
        store.edit { it[USER] = ParkyJson.encodeToString(user) }
        mutable.value = signedIn.copy(user = user)
    }

    suspend fun signOut() = lock.withLock { clear(SessionState.SignedOut()) }

    /** El servidor ya no acepta [token]. Si entretanto se abrió otra sesión, esa sigue */
    suspend fun expire(token: String) = lock.withLock {
        if ((mutable.value as? SessionState.SignedIn)?.token == token) clear(SessionState.SignedOut(expired = true))
    }

    /** Ya se le dijo a la persona que su sesión se cerró */
    suspend fun acknowledge() = lock.withLock { if (mutable.value == SessionState.SignedOut(expired = true)) mutable.value = SessionState.SignedOut() }

    private suspend fun clear(state: SessionState) {
        store.edit { it.remove(USER); it.remove(TOKEN) }
        mutable.value = state
    }

    /** Si la clave del teléfono cambió, el token guardado no se puede leer: toca entrar otra vez */
    private suspend fun read(): SessionState = runCatching {
        val saved = store.data.first()
        SessionState.SignedIn(ParkyJson.decodeFromString(saved[USER]!!), cipher.decrypt(saved[TOKEN]!!))
    }.getOrElse { SessionState.SignedOut() }

    private companion object {
        val USER = stringPreferencesKey("user")
        val TOKEN = stringPreferencesKey("token")
    }
}
