package com.parkyfilms.app.scan

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine

/** Qué pasó al abrir la cámara */
sealed interface Scan {
    data class Read(val text: String) : Scan
    data object Cancelled : Scan
    /** Sin cámara o sin el lector de Google Play: queda escribir el código */
    data object Unavailable : Scan
}

/** Lee un código QR. El mismo lector sirve para el bar, la puerta y las recompensas */
fun interface CodeScanner {
    suspend fun scan(): Scan
}

/**
 * La cámara la abre Google Play en su propia pantalla, así que la app no necesita ese permiso.
 * Se entrega un código por vez.
 */
class PlayCodeScanner(context: Context) : CodeScanner {
    private val client = GmsBarcodeScanning.getClient(
        context, GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).enableAutoZoom().build(),
    )

    override suspend fun scan(): Scan = suspendCancellableCoroutine { waiting ->
        client.startScan()
            .addOnSuccessListener { code -> waiting.resume(code.rawValue?.let(Scan::Read) ?: Scan.Unavailable) }
            .addOnCanceledListener { waiting.resume(Scan.Cancelled) }
            .addOnFailureListener { waiting.resume(Scan.Unavailable) }
    }
}

@Composable
fun rememberCodeScanner(): CodeScanner {
    val context = LocalContext.current
    return remember(context) { PlayCodeScanner(context) }
}
