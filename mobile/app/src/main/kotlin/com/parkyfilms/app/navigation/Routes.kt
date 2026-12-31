package com.parkyfilms.app.navigation

import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable

@Serializable
sealed interface Route : NavKey

/** Las tres pestañas de la barra inferior */
@Serializable data object Billboard : Route
@Serializable data object Snacks : Route
@Serializable data object Profile : Route

@Serializable data object Search : Route
@Serializable data class MovieDetail(val id: Int) : Route
@Serializable data class UpcomingDetail(val id: Int) : Route
@Serializable data class Seats(val showtimeId: String) : Route

@Serializable data object Login : Route
@Serializable data object Register : Route
@Serializable data object ForgotPassword : Route
@Serializable data class LegalText(val privacy: Boolean) : Route

/** Pantallas para entrar: al terminar se cierran juntas */
val NavKey.isAccess: Boolean get() = this is Login || this is Register || this is ForgotPassword

/** Pantallas que empiezan con la sala: arriba, íconos claros */
val NavKey.darkTop: Boolean get() = this is Billboard || this is MovieDetail || this is UpcomingDetail || darkAll

/** Pantallas que son toda sala */
val NavKey.darkAll: Boolean get() = this is Seats

val TABS: List<Route> = listOf(Billboard, Snacks, Profile)
