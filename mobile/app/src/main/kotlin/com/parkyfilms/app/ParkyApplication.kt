package com.parkyfilms.app

import android.app.Application
import com.parkyfilms.app.tickets.Reminders
import dagger.hilt.android.HiltAndroidApp
import javax.inject.Inject

@HiltAndroidApp
class ParkyApplication : Application() {
    @Inject lateinit var reminders: Reminders

    override fun onCreate() {
        super.onCreate()
        reminders.start()
    }
}
