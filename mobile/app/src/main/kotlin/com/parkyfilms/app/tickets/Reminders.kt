package com.parkyfilms.app.tickets

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import com.parkyfilms.app.MainActivity
import com.parkyfilms.app.R
import com.parkyfilms.app.common.load
import com.parkyfilms.core.data.orders.TicketsRepository
import com.parkyfilms.core.model.Ticket
import com.parkyfilms.core.model.clock
import dagger.hilt.android.AndroidEntryPoint
import dagger.hilt.android.qualifiers.ApplicationContext
import java.time.Instant
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull

/**
 * El aviso antes de cada función. Solo se programa el más próximo; al sonar se programa el siguiente.
 * Es inexacto a propósito: unos minutos de diferencia no justifican pedir otro permiso.
 */
@Singleton
class Reminders @Inject constructor(
    @ApplicationContext private val context: Context,
    private val tickets: TicketsRepository,
    private val store: DataStore<Preferences>,
    private val scope: CoroutineScope,
) {
    private val alarms = context.getSystemService(AlarmManager::class.java)
    private val notifications = context.getSystemService(NotificationManager::class.java)
    private val lock = Mutex()

    /** Con cuántos minutos de anticipación avisar, o `null` si no se quieren avisos */
    val minutes: Flow<Int?> = store.data.map { saved -> (saved[MINUTES] ?: DEFAULT).takeIf { it > 0 } }.distinctUntilChanged()

    /** Si ya se le ofreció: se pregunta una vez, después de la primera compra */
    val offered: Flow<Boolean> = store.data.map { it[OFFERED] == true }.distinctUntilChanged()

    val allowed: Boolean
        get() = notifications.areNotificationsEnabled() &&
            (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

    suspend fun setMinutes(minutes: Int?) { store.edit { it[MINUTES] = minutes ?: 0 } }

    suspend fun markOffered() { store.edit { it[OFFERED] = true } }

    fun start() {
        notifications.createNotificationChannel(
            NotificationChannel(CHANNEL, context.getString(R.string.reminder_channel), NotificationManager.IMPORTANCE_HIGH)
                .apply { description = context.getString(R.string.reminder_channel_help) },
        )
        scope.launch {
            combine(tickets.tickets, minutes, ::Pair).collect { (tickets, _) ->
                sync()
                // Sin la entrada, su aviso sobra: se usó, se canceló o se cerró la sesión
                val valid = tickets.filter { it.usedAt == null }.map { it.orderId }.toSet()
                notifications.activeNotifications.filter { it.tag !in valid }.forEach { notifications.cancel(it.tag, it.id) }
            }
        }
    }

    /** Avisa si ya es hora y programa el siguiente aviso */
    suspend fun sync() = lock.withLock {
        val minutes = minutes.first()
        val planned = store.data.first()[NEXT]?.let(Instant::ofEpochMilli)
        if (minutes != null && planned != null && planned <= Instant.now()) {
            val known = tickets.tickets.first()
            // La función pudo cambiar o cancelarse. Sin conexión se avisa con lo que hay
            withTimeoutOrNull(WAIT) { load { tickets.refresh() } }
            dueNow(known, tickets.tickets.first(), planned, minutes, Instant.now()).forEach(::notify)
        }
        plan(remindersFor(tickets.tickets.first(), minutes, Instant.now()).firstOrNull()?.at)
    }

    /**
     * Dos alarmas para el mismo momento, porque ninguna basta sola: la primera llega con hasta 10 minutos
     * de margen, pero espera si el teléfono está en reposo; la segunda no espera, pero puede tardar una hora.
     * La que llegue antes avisa, y la otra ya no encuentra nada pendiente.
     */
    private suspend fun plan(at: Instant?) {
        val (punctual, resting) = List(2) {
            PendingIntent.getBroadcast(context, it, Intent(context, ReminderReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }
        if (at == null) {
            alarms.cancel(punctual)
            alarms.cancel(resting)
        } else {
            alarms.setWindow(AlarmManager.RTC_WAKEUP, at.toEpochMilli(), MARGIN, punctual)
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.toEpochMilli(), resting)
        }
        store.edit { if (at == null) it.remove(NEXT) else it[NEXT] = at.toEpochMilli() }
    }

    private fun notify(ticket: Ticket) {
        if (!allowed) return
        val open = Intent(context, MainActivity::class.java).putExtra(MainActivity.TICKET, ticket.orderId).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val text = context.getString(R.string.reminder_text, clock(ticket.time), ticket.room, ticket.seats.joinToString(", "))
        notifications.notify(
            ticket.orderId, 0,
            NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(context.getColor(R.color.brand_green))
                .setContentTitle(context.getString(R.string.reminder_title, ticket.movieTitle, countdown(ticket.startsAt, Instant.now()).text(context.resources)))
                .setContentText(text)
                .setStyle(NotificationCompat.BigTextStyle().bigText(text))
                .setCategory(NotificationCompat.CATEGORY_EVENT)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setContentIntent(PendingIntent.getActivity(context, ticket.orderId.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
                .setAutoCancel(true)
                .build(),
        )
    }

    companion object {
        /** Los que se pueden elegir */
        val CHOICES = listOf(120, 60, 30)
        private const val DEFAULT = 120
        private const val CHANNEL = "reminders"
        private const val WAIT = 6000L
        private const val MARGIN = 10 * 60_000L
        private val MINUTES = intPreferencesKey("reminder_minutes")
        private val NEXT = longPreferencesKey("reminder_next")
        private val OFFERED = booleanPreferencesKey("reminder_offered")
    }
}

/** Suena la alarma, o el teléfono se reinició y hay que volver a programarla */
@AndroidEntryPoint
class ReminderReceiver : BroadcastReceiver() {
    @Inject lateinit var reminders: Reminders
    @Inject lateinit var scope: CoroutineScope

    override fun onReceive(context: Context, intent: Intent) {
        val work = goAsync()
        scope.launch { try { reminders.sync() } finally { work.finish() } }
    }
}
