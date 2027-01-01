package com.parkyfilms.app

import androidx.compose.animation.ContentTransform
import androidx.compose.animation.ExperimentalSharedTransitionApi
import androidx.compose.animation.SharedTransitionLayout
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.navigation3.rememberViewModelStoreNavEntryDecorator
import androidx.navigation3.runtime.NavKey
import androidx.navigation3.runtime.entryProvider
import androidx.navigation3.runtime.rememberSaveableStateHolderNavEntryDecorator
import androidx.navigation3.ui.NavDisplay
import com.parkyfilms.app.auth.ForgotPasswordScreen
import com.parkyfilms.app.auth.LoginScreen
import com.parkyfilms.app.auth.RegisterScreen
import com.parkyfilms.app.booking.CheckoutScreen
import com.parkyfilms.app.booking.SeatsScreen
import com.parkyfilms.app.booking.timeLeft
import com.parkyfilms.app.common.LocalSharedScope
import com.parkyfilms.app.info.LegalScreen
import com.parkyfilms.app.info.QuestionsScreen
import com.parkyfilms.app.info.SupportScreen
import com.parkyfilms.app.movies.BillboardScreen
import com.parkyfilms.app.movies.FavoritesScreen
import com.parkyfilms.app.movies.MovieLinks
import com.parkyfilms.app.movies.MovieScreen
import com.parkyfilms.app.movies.SearchScreen
import com.parkyfilms.app.movies.UpcomingScreen
import com.parkyfilms.app.navigation.Billboard
import com.parkyfilms.app.navigation.ChangePassword
import com.parkyfilms.app.navigation.Checkout
import com.parkyfilms.app.navigation.DeleteAccount
import com.parkyfilms.app.navigation.Favorites
import com.parkyfilms.app.navigation.ForgotPassword
import com.parkyfilms.app.navigation.History
import com.parkyfilms.app.navigation.LegalText
import com.parkyfilms.app.navigation.Login
import com.parkyfilms.app.navigation.MovieDetail
import com.parkyfilms.app.navigation.MyReviews
import com.parkyfilms.app.navigation.Navigator
import com.parkyfilms.app.navigation.OrderView
import com.parkyfilms.app.navigation.PaymentData
import com.parkyfilms.app.navigation.Personal
import com.parkyfilms.app.navigation.Pickup
import com.parkyfilms.app.navigation.PointsHistory
import com.parkyfilms.app.navigation.PreferenceSettings
import com.parkyfilms.app.navigation.Profile
import com.parkyfilms.app.navigation.Questions
import com.parkyfilms.app.navigation.RedemptionView
import com.parkyfilms.app.navigation.Redemptions
import com.parkyfilms.app.navigation.Register
import com.parkyfilms.app.navigation.ReminderSettings
import com.parkyfilms.app.navigation.ReviewForm
import com.parkyfilms.app.navigation.Reviews
import com.parkyfilms.app.navigation.Rewards
import com.parkyfilms.app.navigation.Route
import com.parkyfilms.app.navigation.Search
import com.parkyfilms.app.navigation.Seats
import com.parkyfilms.app.navigation.SnackStep
import com.parkyfilms.app.navigation.Snacks
import com.parkyfilms.app.navigation.Staff
import com.parkyfilms.app.navigation.Support
import com.parkyfilms.app.navigation.TicketView
import com.parkyfilms.app.navigation.UpcomingDetail
import com.parkyfilms.app.navigation.darkAll
import com.parkyfilms.app.navigation.darkTop
import com.parkyfilms.app.navigation.isAccess
import com.parkyfilms.app.navigation.isPurchase
import com.parkyfilms.app.navigation.rememberNavigator
import com.parkyfilms.app.orders.HistoryScreen
import com.parkyfilms.app.orders.OrderScreen
import com.parkyfilms.app.pickup.PickupScreen
import com.parkyfilms.app.points.PointsHistoryScreen
import com.parkyfilms.app.points.PointsScreen
import com.parkyfilms.app.points.RedemptionScreen
import com.parkyfilms.app.points.RedemptionsScreen
import com.parkyfilms.app.profile.DeleteAccountScreen
import com.parkyfilms.app.profile.PasswordScreen
import com.parkyfilms.app.profile.PaymentDataScreen
import com.parkyfilms.app.profile.PersonalScreen
import com.parkyfilms.app.profile.PreferencesScreen
import com.parkyfilms.app.profile.ProfileScreen
import com.parkyfilms.app.profile.ReminderScreen
import com.parkyfilms.app.reviews.ReviewFormScreen
import com.parkyfilms.app.reviews.ReviewsScreen
import com.parkyfilms.app.snacks.SnackStepScreen
import com.parkyfilms.app.snacks.SnacksScreen
import com.parkyfilms.app.staff.StaffScreen
import com.parkyfilms.app.tickets.TicketScreen
import com.parkyfilms.app.tickets.TicketStub
import com.parkyfilms.app.tickets.nextTicket
import com.parkyfilms.app.tickets.rememberNow
import com.parkyfilms.core.data.booking.HoldEvent
import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.user
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.PurchaseStub
import com.parkyfilms.core.designsystem.component.TicketShape
import com.parkyfilms.core.designsystem.theme.Brand
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.SystemBarIcons
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.CINEMA_ZONE
import com.parkyfilms.core.model.OrderKind
import com.parkyfilms.core.model.Ticket
import com.parkyfilms.core.model.atCinema
import com.parkyfilms.core.model.clock
import com.parkyfilms.core.model.dayInText
import com.parkyfilms.core.model.dayName
import com.parkyfilms.core.model.money
import com.parkyfilms.core.model.shortWeekday
import java.time.LocalDate
import kotlin.coroutines.resume
import kotlinx.coroutines.launch

@OptIn(ExperimentalSharedTransitionApi::class)
@Composable
fun ParkyApp(navigator: Navigator = rememberNavigator(), app: AppViewModel = hiltViewModel()) {
    val dark = isSystemInDarkTheme()
    SystemBarIcons(darkStatus = BuildConfig.DEMO || !dark && !navigator.current.darkTop, darkNavigation = !dark && !navigator.current.darkAll)
    val links = remember(navigator) {
        MovieLinks(
            onMovie = { navigator.open(MovieDetail(it)) },
            onUpcoming = { navigator.open(UpcomingDetail(it)) },
            onShowtime = { navigator.open(Seats(it.id)) },
            onSearch = { navigator.open(Search) },
            onTastes = { navigator.open(PreferenceSettings) },
        )
    }
    val onAccess = { navigator.closeWhile(NavKey::isAccess) }
    val snackbar = remember { SnackbarHostState() }
    val session by app.session.collectAsStateWithLifecycle()
    val expired = stringResource(R.string.session_expired)
    val scope = rememberCoroutineScope()
    LaunchedEffect(session) {
        val signedOut = session as? SessionState.SignedOut ?: return@LaunchedEffect
        navigator.closePrivate()
        if (signedOut.expired) {
            scope.launch { snackbar.showSnackbar(expired) }
            app.sessionNoticeShown()
        }
    }
    val staff = session.user?.staff == true
    LaunchedEffect(session, staff) { if (session != SessionState.Loading && !staff) navigator.closeStaff() }
    val oneMinute = stringResource(R.string.one_minute_left)
    val timeOver = stringResource(R.string.hold_expired)
    LaunchedEffect(Unit) {
        app.holdEvents.collect { event ->
            // Sin asientos no hay compra que pagar: se vuelve a la sala
            if (event == HoldEvent.Expired) navigator.closeWhile { it is SnackStep || it is Checkout }
            launch { snackbar.showSnackbar(if (event == HoldEvent.Expired) timeOver else oneMinute, duration = SnackbarDuration.Long) }
        }
    }
    LifecycleResumeEffect(session.user?.id) { app.resume(); onPauseOrDispose {} }
    val asked by app.ticketToShow.collectAsStateWithLifecycle()
    LaunchedEffect(asked) { asked?.let { navigator.open(TicketView(it)); app.showTicket(null) } }
    val duration = if (ParkyTheme.reduceMotion) 0 else 350
    val fade: ContentTransform = fadeIn(tween(duration)) togetherWith fadeOut(tween(duration))
    Scaffold(
        bottomBar = {
            if (navigator.atRoot) Column {
                if (navigator.tab != Snacks) AtHand(
                    app, showTicket = navigator.tab == Billboard,
                    onPayment = { navigator.open(Checkout) }, onHold = { navigator.open(Seats(it)); navigator.open(SnackStep) },
                    onTicket = { navigator.open(if (it.changePending) OrderView(it.orderId) else TicketView(it.orderId)) },
                )
                val tickets by app.savedTickets.collectAsStateWithLifecycle()
                val now by rememberNow()
                TabBar(navigator.tab, nextTicket(tickets, now), navigator::openTab)
            }
        },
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
                        entry<Billboard> { BillboardScreen(links, padding) }
                        entry<Search> { SearchScreen(links, navigator::back) }
                        entry<MovieDetail> { MovieScreen(it.id, navigator::back, links.onShowtime, navigator::open) }
                        entry<Reviews> { ReviewsScreen(it.movieId, navigator::back, navigator::open) }
                        entry<MyReviews> { ReviewsScreen(null, navigator::back, navigator::open) }
                        entry<ReviewForm> { ReviewFormScreen(it, navigator::back) }
                        entry<Favorites> { FavoritesScreen(navigator::back, links.onMovie, { navigator.openTab(Billboard) }) }
                        entry<UpcomingDetail> { UpcomingScreen(it.id, navigator::back) }
                        entry<Seats> { SeatsScreen(it.showtimeId, navigator::back, { navigator.open(Login) }, { navigator.open(SnackStep) }) }
                        entry<SnackStep> { SnackStepScreen(navigator::back, { navigator.open(Checkout) }) }
                        entry<Checkout> {
                            CheckoutScreen(navigator::back, onApproved = { id, paid -> navigator.replace(TicketView(id, paid.pointsEarned, paid.receiptTo)) { !it.isPurchase } }, onLegal = { navigator.open(LegalText(it)) })
                        }
                        entry<TicketView> {
                            TicketScreen(it.orderId, it.pointsEarned, it.receiptTo, navigator::back, { navigator.open(OrderView(it.orderId)) }, { navigator.replace(OrderView(it.orderId, it.pointsEarned, it.receiptTo)) })
                        }
                        entry<Pickup> { PickupScreen(it.orderId, navigator::back) { navigator.openTab(Snacks) } }
                        entry<OrderView> { OrderScreen(it.orderId, it.pointsEarned, it.receiptTo, navigator::back, { navigator.open(Pickup(it.orderId)) }) { navigator.open(TicketView(it.orderId)) } }
                        entry<History> {
                            HistoryScreen(navigator::back, { id -> navigator.open(OrderView(id)) }, { id -> navigator.open(TicketView(id)) }, { kind -> navigator.openTab(if (kind == OrderKind.TICKETS) Billboard else Snacks) })
                        }
                        entry<Snacks> { SnacksScreen(padding, onContinue = { navigator.open(if (session.user == null) Login else Checkout) }) }
                        entry<Rewards> { PointsScreen(navigator::open, padding) }
                        entry<RedemptionView> { RedemptionScreen(it.code, it.pointsUsed, navigator::back) }
                        entry<Redemptions> { RedemptionsScreen(navigator::back, navigator::open) }
                        entry<PointsHistory> { PointsHistoryScreen(navigator::back) }
                        entry<Profile> { ProfileScreen(navigator::open, padding) }
                        entry<Staff> { StaffScreen(navigator::back) }
                        entry<Login> {
                            LoginScreen(navigator::back, onAccess, { navigator.open(Register) }, { navigator.open(ForgotPassword) })
                        }
                        entry<Register> { RegisterScreen(navigator::back, onAccess, { navigator.open(LegalText(it)) }) }
                        entry<ForgotPassword> { ForgotPasswordScreen(navigator::back) }
                        entry<Personal> { PersonalScreen(navigator::back) }
                        entry<PaymentData> { PaymentDataScreen(navigator::back) }
                        entry<PreferenceSettings> { PreferencesScreen(navigator::back) }
                        entry<ChangePassword> { PasswordScreen(navigator::back) }
                        entry<ReminderSettings> { ReminderScreen(navigator::back) }
                        entry<DeleteAccount> { DeleteAccountScreen(navigator::back) } // Al eliminarla se cierra la sesión, y con ella esta pantalla
                        entry<Support> { SupportScreen(navigator::back) }
                        entry<Questions> { QuestionsScreen(navigator::back) { navigator.open(Support) } }
                        entry<LegalText> { LegalScreen(it.privacy, navigator::back) }
                    },
                )
            }
        }
    }
}

/** Lo que la persona necesita tener a mano: un pago por confirmar, asientos apartados o su próxima entrada */
@Composable
private fun AtHand(app: AppViewModel, showTicket: Boolean, onPayment: () -> Unit, onHold: (showtimeId: String) -> Unit, onTicket: (Ticket) -> Unit) {
    val tickets by app.savedTickets.collectAsStateWithLifecycle()
    val payment by app.paymentPending.collectAsStateWithLifecycle()
    val hold by app.hold.collectAsStateWithLifecycle()
    val seconds by app.secondsLeft.collectAsStateWithLifecycle()
    val seats = hold?.seats?.joinToString(", ") { it.name }.orEmpty()
    val margins = Modifier.padding(horizontal = 14.dp, vertical = 8.dp)
    if (payment) {
        val text = stringResource(R.string.payment_pending)
        PurchaseStub(text, stringResource(R.string.unconfirmed_title), stringResource(R.string.check_short), null, stringResource(R.string.unconfirmed_title), onPayment, margins)
    } else if (hold == null) {
        // La próxima entrada va en la pestaña Perfil. Aquí solo sale si el cine cambió algo y falta responder
        val ticket = tickets.find { it.changePending }?.takeIf { showTicket } ?: return
        TicketStub(ticket, margins) { onTicket(ticket) }
    } else hold?.let {
        val total = money(it.seats.sumOf { seat -> seat.price })
        PurchaseStub(
            seats, it.showtime.movieTitle, stringResource(R.string.go_on), total,
            stringResource(R.string.go_on_description, stringResource(R.string.keep_buying), stringResource(R.string.hold_waiting, seats, it.showtime.movieTitle), total),
            { onHold(it.showtime.id) }, margins, time = timeLeft(seconds),
        )
    }
}

/** La próxima entrada, en el sitio del ícono de Perfil. Las letras siguen al tamaño de la entrada; el lector de pantalla la dice completa */
@Composable
private fun TabTicket(ticket: Ticket) {
    val day = ticket.startsAt.atCinema().toLocalDate()
    val today = LocalDate.now(CINEMA_ZONE)
    val text = if (day in today..today.plusDays(1)) dayName(day, today) else "${shortWeekday(day).replaceFirstChar(Char::titlecase)} ${day.dayOfMonth}"
    @Composable
    fun Line(text: String, size: Dp) = Text(text, color = Brand.Ink, maxLines = 1, softWrap = false, style = with(LocalDensity.current) { dataStyle(size.toSp()).copy(lineHeight = size.toSp()) })
    Column(Modifier.requiredSize(54.dp, 40.dp).clip(TabTicketShape).background(Brand.Yellow), Arrangement.spacedBy(2.dp, Alignment.CenterVertically), Alignment.CenterHorizontally) {
        Line(text, 11.dp)
        Line(clock(ticket.time), 18.dp)
    }
}

private val TabTicketShape = TicketShape(corner = 6.dp, notch = 4.dp)

@Composable
private fun TabBar(selected: Route, ticket: Ticket?, onSelect: (Route) -> Unit) {
    val scheme = MaterialTheme.colorScheme
    val waiting = ticket?.let { stringResource(R.string.ticket_waiting, dayInText(it.startsAt.atCinema().toLocalDate(), LocalDate.now(CINEMA_ZONE)), clock(it.time)) }
    NavigationBar(containerColor = scheme.surfaceContainer) {
        for ((route, icon, label) in listOf(
            Triple(Billboard, ParkyIcon.Billboard, R.string.tab_billboard),
            Triple(Snacks, ParkyIcon.Snacks, R.string.tab_snacks),
            Triple(Rewards, ParkyIcon.Gift, R.string.tab_points),
            Triple(Profile, ParkyIcon.Person, R.string.tab_profile),
        )) {
            NavigationBarItem(
                selected = route == selected,
                onClick = { onSelect(route) },
                icon = { if (route == Profile && ticket != null) Box(Modifier.size(24.dp), Alignment.Center) { TabTicket(ticket) } else ParkyIcon(icon) },
                // Con la letra muy grande baja lo justo para que el nombre no se parta
                label = { Text(stringResource(label), if (route == Profile && waiting != null) Modifier.semantics { contentDescription = waiting } else Modifier, softWrap = false, maxLines = 1, autoSize = TextAutoSize.StepBased(10.sp, MaterialTheme.typography.labelMedium.fontSize), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold.takeIf { route == selected }) },
                colors = NavigationBarItemDefaults.colors(
                    selectedIconColor = scheme.onPrimary, indicatorColor = scheme.primary, selectedTextColor = scheme.onSurface,
                    unselectedIconColor = scheme.onSurfaceVariant, unselectedTextColor = scheme.onSurfaceVariant,
                ),
            )
        }
    }
}
