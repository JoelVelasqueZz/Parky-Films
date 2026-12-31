package com.parkyfilms.core.designsystem.theme

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.platform.LocalContext
import coil3.SingletonImageLoader
import coil3.request.ImageRequest
import coil3.request.allowHardware
import coil3.toBitmap
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

private val known = ConcurrentHashMap<String, Tint>()

/** El color de la sala para ese póster. Mientras se calcula, el de la marca */
@Composable
fun rememberTint(poster: String?): Tint {
    val context = LocalContext.current
    val tint by produceState(poster?.let(known::get) ?: Tint.Brand, poster) {
        value = poster?.let { known[it] ?: read(context, it) } ?: Tint.Brand
    }
    return tint
}

private suspend fun read(context: Context, url: String): Tint? {
    val request = ImageRequest.Builder(context).data(url).size(32, 48).allowHardware(false).build()
    val image = SingletonImageLoader.get(context).execute(request).image ?: return null
    return withContext(Dispatchers.Default) {
        val bitmap = image.toBitmap()
        val pixels = IntArray(bitmap.width * bitmap.height)
        bitmap.getPixels(pixels, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
        dominantTint(pixels).also { known[url] = it }
    }
}
