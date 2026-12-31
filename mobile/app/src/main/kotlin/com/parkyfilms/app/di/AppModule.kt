package com.parkyfilms.app.di

import android.content.Context
import android.os.SystemClock
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import com.parkyfilms.app.BuildConfig
import com.parkyfilms.app.common.CinemaClock
import com.parkyfilms.app.common.SystemCinemaClock
import com.parkyfilms.core.data.booking.Uptime
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.network.createParkyApi
import com.parkyfilms.core.data.session.KeystoreCipher
import com.parkyfilms.core.data.session.SessionStore
import com.parkyfilms.core.data.session.dataStoreIn
import com.parkyfilms.core.data.storage.DocumentDao
import com.parkyfilms.core.data.storage.ParkyDatabase
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import java.io.File
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

@Module
@InstallIn(SingletonComponent::class)
object AppModule {
    @Provides @Singleton
    fun scope(): CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    @Provides @Singleton
    fun dataStore(@ApplicationContext context: Context, scope: CoroutineScope): DataStore<Preferences> =
        dataStoreIn(File(context.filesDir, "datastore/parky.preferences_pb"), scope)

    @Provides @Singleton
    fun session(store: DataStore<Preferences>, scope: CoroutineScope) = SessionStore(store, KeystoreCipher(), scope)

    @Provides @Singleton
    fun api(session: SessionStore): ParkyApi = createParkyApi(BuildConfig.API_ORIGIN, session)

    @Provides @Singleton
    fun database(@ApplicationContext context: Context): ParkyDatabase = ParkyDatabase.open(context)

    @Provides
    fun documents(database: ParkyDatabase): DocumentDao = database.documents()

    @Provides
    fun uptime(): Uptime = Uptime(SystemClock::elapsedRealtime)

    @Provides
    fun clock(): CinemaClock = SystemCinemaClock
}
