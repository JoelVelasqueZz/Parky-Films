package com.parkyfilms.app

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import dagger.hilt.android.AndroidEntryPoint

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    private val app: AppViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (savedInstanceState == null) open(intent)
        setContent { ParkyTheme { if (BuildConfig.DEMO) DemoFrame { ParkyApp(app = app) } else ParkyApp(app = app) } }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        open(intent)
    }

    /** Viene de un recordatorio. Solo dice qué entrada mostrar: los datos salen de la sesión abierta */
    private fun open(intent: Intent) { intent.getStringExtra(TICKET)?.let(app::showTicket) }

    companion object {
        const val TICKET = "ticket"
    }
}
