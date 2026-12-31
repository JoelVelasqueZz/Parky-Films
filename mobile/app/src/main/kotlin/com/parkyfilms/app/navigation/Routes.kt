package com.parkyfilms.app.navigation

import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable

@Serializable
sealed interface Route : NavKey

/** Las tres pestañas de la barra inferior */
@Serializable data object Billboard : Route
@Serializable data object Snacks : Route
@Serializable data object Profile : Route

val TABS: List<Route> = listOf(Billboard, Snacks, Profile)
