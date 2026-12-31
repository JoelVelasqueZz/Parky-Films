package com.parkyfilms.app.navigation

import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.navigation3.runtime.NavBackStack
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.rememberNavBackStack
import kotlinx.coroutines.flow.map

/** Cada pestaña guarda su propio recorrido. Atrás en una pestaña vuelve a la cartelera */
@Stable
class Navigator(private val stacks: List<MutableList<NavKey>>, tab: MutableState<Int>) {
    private var index by tab

    val tab: Route get() = TABS[index]
    val current: NavKey get() = stacks[index].last()
    val atRoot: Boolean get() = stacks[index].size == 1

    /** La cartelera queda debajo de las otras pestañas */
    val visible: List<NavKey> get() = if (index == 0) stacks[0] else stacks[0].take(1) + stacks[index]

    fun open(route: Route) {
        if (current != route) stacks[index].add(route)
    }

    /** Tocar la pestaña abierta vuelve a su inicio */
    fun openTab(route: Route) {
        val target = TABS.indexOf(route)
        if (target == index) stacks[index].run { while (size > 1) removeAt(lastIndex) }
        index = target
    }

    fun back() {
        if (!atRoot) stacks[index].removeAt(stacks[index].lastIndex) else index = 0
    }

    /** Cierra las pantallas de arriba mientras cumplan [condition] */
    fun closeWhile(condition: (NavKey) -> Boolean) {
        while (!atRoot && condition(current)) stacks[index].removeAt(stacks[index].lastIndex)
    }

    /** Sin sesión, lo de una cuenta no puede quedar a la vista en ninguna pestaña */
    fun closePrivate() { for (stack in stacks) stack.removeAll(NavKey::isPrivate) }

    /** Sin el rol, tampoco lo del personal */
    fun closeStaff() { for (stack in stacks) stack.removeAll(NavKey::isStaff) }

    /** Cierra lo que haya hasta la última pantalla que cumpla [keep], y abre [route] */
    fun replace(route: Route, keep: (NavKey) -> Boolean = { it != current }) {
        val stack = stacks[index]
        while (stack.size > 1 && !keep(stack.last())) stack.removeAt(stack.lastIndex)
        if (stack.last() != route) stack.add(route)
    }
}

@Composable
fun rememberNavigator(): Navigator {
    val stacks: List<NavBackStack<NavKey>> = TABS.map { rememberNavBackStack(it) }
    val tab = rememberSaveable { mutableIntStateOf(0) }
    return remember { Navigator(stacks, tab) }
}
