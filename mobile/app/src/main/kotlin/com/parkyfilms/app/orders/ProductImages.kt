package com.parkyfilms.app.orders

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.parkyfilms.app.common.assetUrl

/** Lo comprado, en el hueco de una imagen: una sola la llena, y varias se reparten en cuatro. El nombre está siempre al lado */
@Composable
fun ProductImages(images: List<String>) {
    if (images.size <= 1) AsyncImage(assetUrl(images.firstOrNull()), null, Modifier.size(64.dp), contentScale = ContentScale.Fit)
    else Column(Modifier.size(64.dp), Arrangement.spacedBy(4.dp)) {
        for (pair in images.take(4).chunked(2)) Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            for (image in pair) AsyncImage(assetUrl(image), null, Modifier.size(30.dp), contentScale = ContentScale.Fit)
        }
    }
}
