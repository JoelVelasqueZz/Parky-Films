package com.parkyfilms.app

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.parkyfilms.core.designsystem.theme.Brand

/** En la demo, el aviso está siempre arriba. Las pantallas empiezan debajo: la barra de estado ya está ocupada */
@Composable
fun DemoFrame(content: @Composable () -> Unit) = Column(Modifier.fillMaxSize().background(Brand.Yellow)) {
    Text(
        stringResource(R.string.demo_notice), Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 16.dp, vertical = 4.dp),
        Brand.Ink, textAlign = TextAlign.Center, style = MaterialTheme.typography.labelMedium,
    )
    Box(Modifier.weight(1f).consumeWindowInsets(WindowInsets.statusBars)) { content() }
}
