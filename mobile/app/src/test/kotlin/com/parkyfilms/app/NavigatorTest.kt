package com.parkyfilms.app

import androidx.compose.runtime.mutableIntStateOf
import androidx.navigation3.runtime.NavKey
import com.parkyfilms.app.navigation.Billboard
import com.parkyfilms.app.navigation.Navigator
import com.parkyfilms.app.navigation.Profile
import com.parkyfilms.app.navigation.Route
import com.parkyfilms.app.navigation.Snacks
import com.parkyfilms.app.navigation.TABS
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class NavigatorTest {
    private val navigator = Navigator(TABS.map { mutableListOf<NavKey>(it) }, mutableIntStateOf(0))

    // Cualquier pantalla interior: aquí solo importa el orden
    private val inner: Route = Snacks

    @Test fun `cada pestaña recuerda por dónde iba`() {
        navigator.open(inner)
        navigator.openTab(Profile)
        assertEquals(Profile, navigator.current)
        navigator.openTab(Billboard)
        assertEquals(inner, navigator.current)
    }

    @Test fun `tocar la pestaña abierta vuelve a su inicio`() {
        navigator.open(inner)
        navigator.openTab(Billboard)
        assertTrue(navigator.atRoot)
    }

    @Test fun `atrás desde otra pestaña lleva a la cartelera`() {
        navigator.openTab(Profile)
        assertEquals(listOf(Billboard, Profile), navigator.visible)
        navigator.back()
        assertEquals(Billboard, navigator.current)
    }

    @Test fun `tocar dos veces no abre la misma pantalla dos veces`() {
        navigator.open(inner); navigator.open(inner)
        navigator.back()
        assertTrue(navigator.atRoot)
    }

    @Test fun `reemplazar conserva el inicio de la pestaña`() {
        navigator.open(inner)
        navigator.replace(Profile) { it == Billboard }
        assertEquals(listOf(Billboard, Profile), navigator.visible)
    }
}
