package com.parkyfilms.app.di

import com.parkyfilms.app.BuildConfig
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.network.createParkyApi
import com.parkyfilms.core.data.session.SessionStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object ApiModule {
    @Provides @Singleton
    fun api(session: SessionStore): ParkyApi = createParkyApi(BuildConfig.API_ORIGIN, session)
}
