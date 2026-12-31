package com.parkyfilms.app.auth

import android.content.Context
import android.util.Log
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import com.parkyfilms.core.model.GoogleNonce

/** Abre la ventana de Google sobre [activity] y devuelve el token firmado. La app nunca ve la contraseña */
suspend fun askGoogle(activity: Context, nonce: GoogleNonce): GoogleAnswer {
    val option = GetSignInWithGoogleOption.Builder(nonce.clientId).setNonce(nonce.nonce).build()
    return try {
        val credential = CredentialManager.create(activity).getCredential(activity, GetCredentialRequest(listOf(option))).credential
        if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
            GoogleAnswer.Token(GoogleIdTokenCredential.createFrom(credential.data).idToken)
        } else GoogleAnswer.Unavailable
    } catch (_: GetCredentialCancellationException) {
        GoogleAnswer.Cancelled
    } catch (_: NoCredentialException) {
        GoogleAnswer.NoAccount
    } catch (e: GetCredentialException) {
        // Solo el tipo: el detalle puede llevar datos de la cuenta
        Log.w("Parky", "Google no pudo entregar la cuenta: ${e.type}")
        GoogleAnswer.Unavailable
    } catch (_: GoogleIdTokenParsingException) {
        GoogleAnswer.Unavailable
    }
}
