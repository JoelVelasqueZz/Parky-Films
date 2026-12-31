package com.parkyfilms.app.common

import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionScope
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.navigation3.ui.LocalNavAnimatedContentScope
import com.parkyfilms.app.BuildConfig
import com.parkyfilms.app.R
import com.parkyfilms.core.designsystem.theme.ParkyTheme

/** Las imágenes de la API vienen con una ruta relativa */
fun assetUrl(path: String?): String? = path?.let { if (it.startsWith("http")) it else "${BuildConfig.API_ORIGIN}/$it" }

@Composable
fun languageName(id: String?): String = when (id) {
    "subtitulada" -> stringResource(R.string.language_subtitled)
    "original" -> stringResource(R.string.language_original)
    else -> stringResource(R.string.language_dubbed)
}

@OptIn(ExperimentalSharedTransitionApi::class)
val LocalSharedScope = compositionLocalOf<SharedTransitionScope?> { null }

/** El póster viaja de una pantalla a otra: es la misma película */
@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun Modifier.sharedPoster(key: String): Modifier {
    val shared = LocalSharedScope.current
    if (shared == null || ParkyTheme.reduceMotion) return this
    return with(shared) {
        this@sharedPoster.sharedElement(rememberSharedContentState(key), LocalNavAnimatedContentScope.current, boundsTransform = { _, _ -> tween(350, easing = ParkyTheme.easing) })
    }
}
