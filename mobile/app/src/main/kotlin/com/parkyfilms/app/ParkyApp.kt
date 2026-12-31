package com.parkyfilms.app

import androidx.compose.animation.ContentTransform
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionLayout
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.ui.NavDisplay
import com.parkyfilms.app.auth.ForgotPasswordScreen
import com.parkyfilms.app.auth.LoginScreen
import com.parkyfilms.app.auth.RegisterScreen
import com.parkyfilms.app.common.LocalSharedScope
import com.parkyfilms.app.info.LegalScreen
import com.parkyfilms.app.movies.BillboardScreen
import com.parkyfilms.app.movies.MovieLinks
import com.parkyfilms.app.movies.MovieScreen
import com.parkyfilms.app.movies.SearchScreen
import com.parkyfilms.app.movies.UpcomingScreen
import com.parkyfilms.app.navigation.Billboard
import com.parkyfilms.app.navigation.ForgotPassword
import com.parkyfilms.app.navigation.LegalText
import com.parkyfilms.app.navigation.Login
import com.parkyfilms.app.navigation.MovieDetail
import com.parkyfilms.app.navigation.Navigator
import com.parkyfilms.app.navigation.Profile
import com.parkyfilms.app.navigation.Register
import com.parkyfilms.app.navigation.Route
import com.parkyfilms.app.navigation.Search
import com.parkyfilms.app.navigation.Seats
import com.parkyfilms.app.navigation.Snacks
import com.parkyfilms.app.navigation.UpcomingDetail
import com.parkyfilms.app.navigation.darkAll
import com.parkyfilms.app.navigation.darkTop
import com.parkyfilms.app.navigation.isAccess
import com.parkyfilms.app.navigation.rememberNavigator
import com.parkyfilms.app.profile.ProfileScreen
import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.SystemBarIcons

@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun ParkyApp(navigator: Navigator = rememberNavigator(), app: AppViewModel = hiltViewModel()) {
    val dark = isSystemInDarkTheme()
    SystemBarIcons(darkStatus = !dark && !navigator.current.darkTop, darkNavigation = !dark && !navigator.current.darkAll)
    val links = remember(navigator) {
        MovieLinks(
            onMovie = { navigator.open(MovieDetail(it)) },
            onUpcoming = { navigator.open(UpcomingDetail(it)) },
            onShowtime = { navigator.open(Seats(it.id)) },
            onSearch = { navigator.open(Search) },
        )
    }
    val onAccess = { navigator.closeWhile(NavKey::isAccess) }
    val snackbar = remember { SnackbarHostState() }
    val session by app.session.collectAsStateWithLifecycle()
    val expired = stringResource(R.string.session_expired)
    LaunchedEffect(session) { if (session == SessionState.SignedOut(expired = true)) snackbar.showSnackbar(expired) }
    val duration = if (ParkyTheme.reduceMotion) 0 else 350
    val fade: ContentTransform = fadeIn(tween(duration)) togetherWith fadeOut(tween(duration))
    Scaffold(
        bottomBar = { if (navigator.atRoot) TabBar(navigator.tab, navigator::openTab) },
        snackbarHost = { SnackbarHost(snackbar, Modifier.navigationBarsPadding()) },
        containerColor = MaterialTheme.colorScheme.background,
        contentWindowInsets = WindowInsets(0),
    ) { padding ->
        SharedTransitionLayout {
            CompositionLocalProvider(LocalSharedScope provides this) {
                NavDisplay(
                    backStack = navigator.visible,
                    modifier = Modifier.fillMaxSize(),
                    onBack = navigator::back,
                    entryDecorators = listOf(rememberSaveableStateHolderNavEntryDecorator(), rememberViewModelStoreNavEntryDecorator()),
                    transitionSpec = { fade },
                    popTransitionSpec = { fade },
                    predictivePopTransitionSpec = { fade },
                    entryProvider = entryProvider {
                        val inside = Modifier.padding(padding).statusBarsPadding()
                        entry<Billboard> { BillboardScreen(links, padding) }
                        entry<Search> { SearchScreen(links, navigator::back) }
                        entry<MovieDetail> { MovieScreen(it.id, navigator::back, links.onShowtime) }
                        entry<UpcomingDetail> { UpcomingScreen(it.id, navigator::back) }
                        entry<Seats> { MessageState(ParkyIcon.Ticket, "Asientos", it.showtimeId, inside) }
                        entry<Snacks> { MessageState(ParkyIcon.Snacks, stringResource(R.string.tab_snacks), "", inside) }
                        entry<Profile> { ProfileScreen(navigator::open, padding) }
                        entry<Login> {
                            LoginScreen(navigator::back, onAccess, { navigator.open(Register) }, { navigator.open(ForgotPassword) })
                        }
                        entry<Register> { RegisterScreen(navigator::back, onAccess, { navigator.open(LegalText(it)) }) }
                        entry<ForgotPassword> { ForgotPasswordScreen(navigator::back) }
                        entry<LegalText> { LegalScreen(it.privacy, navigator::back) }
                    },
                )
            }
        }
    }
}

@Composable
private fun TabBar(selected: Route, onSelect: (Route) -> Unit) {
    val scheme = MaterialTheme.colorScheme
    NavigationBar(containerColor = scheme.surfaceContainer) {
        for ((route, icon, label) in listOf(
            Triple(Billboard, ParkyIcon.Billboard, R.string.tab_billboard),
            Triple(Snacks, ParkyIcon.Snacks, R.string.tab_snacks),
            Triple(Profile, ParkyIcon.Person, R.string.tab_profile),
        )) {
            NavigationBarItem(
                selected = route == selected,
                onClick = { onSelect(route) },
                icon = { ParkyIcon(icon) },
                label = { Text(stringResource(label), style = MaterialTheme.typography.labelMedium) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = scheme.onPrimary, indicatorColor = scheme.primary, selectedTextColor = scheme.onSurface,
                    unselectedIconColor = scheme.onSurfaceVariant, unselectedTextColor = scheme.onSurfaceVariant,
                ),
            )
        }
    }
}
