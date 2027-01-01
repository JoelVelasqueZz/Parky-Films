package com.parkyfilms.app.common

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import com.parkyfilms.core.designsystem.theme.Brand

/** La foto recortada de un producto o una recompensa. De noche va sobre claro: los envases son verdes y se perderían */
@Composable
fun ProductImage(image: String?, size: Dp, modifier: Modifier = Modifier) {
    val dark = MaterialTheme.colorScheme.background.luminance() < 0.5f
    val tile = if (dark) Modifier.clip(MaterialTheme.shapes.medium).background(Brand.Paper).padding(6.dp) else Modifier
    AsyncImage(assetUrl(image), null, modifier.size(size).then(tile), contentScale = ContentScale.Fit)
}
