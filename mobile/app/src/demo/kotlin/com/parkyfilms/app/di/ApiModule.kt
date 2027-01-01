package com.parkyfilms.app.di

import android.content.Context
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.demo.demoApi
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import java.io.File
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

@Module
@InstallIn(SingletonComponent::class)
object ApiModule {
    @Provides @Singleton
    fun api(@ApplicationContext context: Context, session: SessionStore, scope: CoroutineScope): ParkyApi {
        val api = demoApi({ context.assets.open("demo.json").bufferedReader().use { it.readText() } }, File(context.filesDir, "demo.json"))
        // No hay cuentas: se entra directo con la persona de ejemplo
        scope.launch { if (session.current() !is SessionState.SignedIn) session.signIn(api.verify().user, "demo") }
        return api
    }
}
