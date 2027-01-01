package com.parkyfilms.app

import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.runtime.Composable
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.doubleClick
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.junit4.accessibility.enableAccessibilityChecks
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.pinch
import com.google.zxing.BinaryBitmap
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import com.parkyfilms.app.booking.CheckoutScreen
import com.parkyfilms.app.booking.CheckoutViewModel
import com.parkyfilms.app.booking.SeatsScreen
import com.parkyfilms.app.booking.SeatsViewModel
import com.parkyfilms.app.common.CinemaClock
import com.parkyfilms.app.navigation.RedemptionView
import com.parkyfilms.app.navigation.Route
import com.parkyfilms.app.pickup.PickupScreen
import com.parkyfilms.app.pickup.PickupViewModel
import com.parkyfilms.app.points.PointsScreen
import com.parkyfilms.app.points.PointsViewModel
import com.parkyfilms.app.profile.PreferencesScreen
import com.parkyfilms.app.profile.PreferencesViewModel
import com.parkyfilms.app.reviews.ReviewsScreen
import com.parkyfilms.app.reviews.ReviewsViewModel
import com.parkyfilms.app.scan.Scan
import com.parkyfilms.app.staff.BarQueue
import com.parkyfilms.app.staff.BarQueueViewModel
import com.parkyfilms.app.staff.BarScanViewModel
import com.parkyfilms.app.staff.DoorViewModel
import com.parkyfilms.app.staff.RewardDeskViewModel
import com.parkyfilms.app.staff.SentCodes
import com.parkyfilms.app.staff.StaffScreen
import com.parkyfilms.app.tickets.Reminders
import com.parkyfilms.app.tickets.TicketScreen
import com.parkyfilms.app.tickets.TicketViewModel
import com.parkyfilms.core.data.account.AccountRepository
import com.parkyfilms.core.data.booking.CartStore
import com.parkyfilms.core.data.booking.HoldStore
import com.parkyfilms.core.data.booking.PaymentFlow
import com.parkyfilms.core.data.catalog.CatalogRepository
import com.parkyfilms.core.data.info.InfoRepository
import com.parkyfilms.core.data.network.Pagination
import com.parkyfilms.core.data.network.ReviewPage
import com.parkyfilms.core.data.orders.BarOrdersRepository
import com.parkyfilms.core.data.orders.TicketsRepository
import com.parkyfilms.core.data.points.RedemptionsRepository
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.model.BarAdvance
import com.parkyfilms.core.model.BarCheck
import com.parkyfilms.core.model.BarOrder
import com.parkyfilms.core.model.BarOrderState
import com.parkyfilms.core.model.BarScanned
import com.parkyfilms.core.model.Cancellation
import com.parkyfilms.core.model.CheckResult
import com.parkyfilms.core.model.CodeRequest
import com.parkyfilms.core.model.Level
import com.parkyfilms.core.model.LevelTier
import com.parkyfilms.core.model.NextLevel
import com.parkyfilms.core.model.Payment
import com.parkyfilms.core.model.PaymentState
import com.parkyfilms.core.model.Points
import com.parkyfilms.core.model.PreferencesUpdate
import com.parkyfilms.core.model.Redeemed
import com.parkyfilms.core.model.Redemption
import com.parkyfilms.core.model.Review
import com.parkyfilms.core.model.ReviewList
import com.parkyfilms.core.model.ReviewPermission
import com.parkyfilms.core.model.ReviewStats
import com.parkyfilms.core.model.Reward
import com.parkyfilms.core.model.Ticket
import com.parkyfilms.core.model.TicketCheck
import com.parkyfilms.core.model.TicketType
import com.parkyfilms.core.model.TodayShow
import com.parkyfilms.core.model.User
import java.net.ConnectException
import java.time.Instant
import java.time.LocalTime
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test

/** Las pantallas que no pueden fallar, sin red y con la revisión de accesibilidad de Android en cada toque */
class ScreensTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()

    private class CinemaApi : BookingApi() {
        val ticket = Ticket("o1", "VUVD82DNHU", "Duna", null, TODAY, LocalTime.of(19, 50), "Sala 4", listOf("A1", "A2"), Instant.now().plusSeconds(7200), format = "2D", language = "doblada")
        override suspend fun tickets() = answer(listOf(ticket))
        override suspend fun cancellation(id: String) = answer(Cancellation(false))

        val check = TicketCheck(CheckResult.VALID, people = 3, types = mapOf(TicketType.ADULT to 2, TicketType.CHILD to 1), seats = listOf("A1", "A2", "A3"))
        val delivered = mutableListOf<String>()
        val redeemed = mutableListOf<Int>()
        val preferences = mutableListOf<PreferencesUpdate>()
        override suspend fun todayShows() = answer(emptyList<TodayShow>())
        override suspend fun validateTicket(body: CodeRequest) = if (offline) throw ConnectException() else check
        override suspend fun barQueue() = answer(listOf(BarOrder("0a1b2c3d-x", if (delivered.isEmpty()) BarOrderState.READY else BarOrderState.DELIVERED, TODAY, "1 × Agua")))
        override suspend fun advanceBarOrder(orderId: String, body: BarAdvance) { delivered += orderId }
        override suspend fun scanBarOrder(body: CodeRequest) = answer(BarCheck(BarScanned.READY, BarOrder("0a1b2c3d-x", BarOrderState.READY, TODAY, "1 × Agua")))
        override suspend fun barOrders() = answer(listOf(BarOrder("0a1b2c3d-x", BarOrderState.PAID, TODAY, "1 × Agua", qr = "PF-S1:VUVD82DNHU")))
        override suspend fun points() = answer(Points(243, 2.43))
        override suspend fun level() = answer(Level("extra", 1, NextLevel("reparto", 5), null, listOf(LevelTier("extra", "Extra", 1, 100), LevelTier("reparto", "Reparto", 6, 200))))
        override suspend fun rewards() = answer(listOf(Reward(2, "Combo de dulces", "Dulces surtidos", 200, stock = 5, validDays = 30), Reward(3, "Acceso VIP", "Una sala mejor", 800, stock = 3, validDays = 30)))
        override suspend fun redemptions() = answer(emptyList<Redemption>())
        override suspend fun redeem(id: Int): Redeemed { redeemed += id; return answer(Redeemed("8EWAYP0T", 200, Instant.now().plusSeconds(86_400))) }
        override suspend fun savePreferences(body: PreferencesUpdate) { preferences += body }
        override suspend fun reviews(movieId: Int, page: Int, limit: Int) = answer(
            ReviewPage(
                ReviewList(listOf(Review(1, 7, movieId = 1, title = "Gran final", text = "Me gustó de principio a fin", rating = 5, createdAt = Instant.now(), author = "Ana V.")), ReviewStats(1, 5.0), ReviewPermission.DONE),
                Pagination(1, totalPages = 1),
            ),
        )
    }

    private val api = CinemaApi()
    private val documents = FakeDocuments()
    private val session = testSession()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val payments by lazy { PaymentFlow(api, documents, session, scope) }
    private val holds by lazy { HoldStore(api, session, payments, SystemClock::elapsedRealtime, scope) }

    @Before fun signIn() {
        rule.enableAccessibilityChecks()
        runBlocking { session.signIn(User(7, "Ana Vera", "ana@cine.test"), "token") }
    }

    private fun show(screen: @Composable () -> Unit) = rule.setContent { ParkyTheme(dark = false, content = screen) }
    private fun waitFor(description: String) = rule.waitUntil(5_000) { rule.onAllNodes(hasContentDescription(description, substring = true)).fetchSemanticsNodes().isNotEmpty() }
    private fun waitForText(text: String) = rule.waitUntil(5_000) { runCatching { rule.onNodeWithText(text, substring = true).assertExists() }.isSuccess }

    @Test fun seats_choosesTwoAndReservesThem() {
        api.taken = setOf(3)
        var reserved = 0
        val model = SeatsViewModel("a", api, holds, CatalogRepository(api, documents), session)
        show { SeatsScreen("a", {}, {}, { reserved++ }, model) }
        waitFor("Fila A, asiento 1,")
        rule.onNodeWithContentDescription("Fila A, asiento 3,", substring = true).assertIsNotEnabled()
        rule.onNodeWithContentDescription("Fila A, asiento 1,", substring = true).performClick().assertIsOn()
        rule.onNodeWithContentDescription("Fila A, asiento 2,", substring = true).performClick()
        rule.onNodeWithContentDescription("Reservar A1, A2 por $11.00").performClick()
        rule.waitUntil(5_000) { reserved == 1 }
        assertEquals(listOf(1, 2), api.reserved.single().seats.map { it.seatId })
    }

    @Test fun seats_zoomWithTwoFingersInAnyDirection() {
        val model = SeatsViewModel("a", api, holds, CatalogRepository(api, documents), session)
        show { SeatsScreen("a", {}, {}, {}, model) }
        waitFor("Fila A, asiento 1,")
        val bounds = rule.onNodeWithContentDescription("Fila A, asiento 3,", substring = true).fetchSemanticsNode().boundsInRoot
        for (direction in listOf(Offset(1f, 0f), Offset(0f, 1f), Offset(1f, 1f))) {
            rule.onRoot().performTouchInput { pinch(bounds.center - direction * 40f, bounds.center - direction * 220f, bounds.center + direction * 40f, bounds.center + direction * 220f) }
            rule.onNodeWithText("Ver toda la sala").performScrollTo().performClick()
            rule.onNodeWithText("Acercar la sala").assertExists()
        }
        assertTrue(model.state.value.choices.isEmpty())
    }

    @Test fun payment_explainsTheRejectionAndNeverChargesTwice() {
        api.current = hold()
        api.payAnswers += { Payment("k", PaymentState.REJECTED, 11.0, reason = "El banco no aceptó el pago") }
        api.payAnswers += { Payment("k", PaymentState.APPROVED, 11.0, orderId = "o1", pointsEarned = 11) }
        val approved = mutableListOf<String>()
        val cart = CartStore(documents, session, scope)
        val model = CheckoutViewModel(api, holds, cart, payments, AccountRepository(api, InfoRepository(api, documents)), session, CinemaClock { TODAY.atTime(12, 0) })
        show { CheckoutScreen({}, { order, _ -> approved += order }, {}, model) }
        waitFor("Pagar $11.00")
        rule.onNodeWithContentDescription("Pagar $11.00", substring = true).performClick()
        waitForText("El banco no aceptó el pago")
        rule.onNodeWithText("El banco no aceptó el pago", substring = true).assertIsDisplayed()
        rule.onNodeWithContentDescription("Pagar $11.00", substring = true).performTouchInput { doubleClick() }
        rule.waitUntil(5_000) { approved.isNotEmpty() }
        assertEquals(listOf("o1"), approved)
        assertEquals(2, api.paid.size)
    }

    @Test fun ticket_canBeScannedWithoutConnection() {
        val tickets = TicketsRepository(api, documents, session, scope)
        runBlocking { tickets.refresh() }
        api.offline = true
        val model = TicketViewModel("o1", api, tickets, Reminders(rule.activity, tickets, FakePreferences(), scope))
        show { TicketScreen("o1", 11, "ana@cine.test", {}, {}, {}, model) }
        waitFor("Código QR")
        rule.onNodeWithText("Enviaremos el comprobante a ana@cine.test", substring = true).assertExists()
        val qr = rule.onNode(hasContentDescription("Código QR", substring = true) and SemanticsMatcher.expectValue(SemanticsProperties.Role, Role.Image))
        val image = qr.performScrollTo().captureToImage().asAndroidBitmap()
        val pixels = IntArray(image.width * image.height).also { image.getPixels(it, 0, image.width, 0, 0, image.width, image.height) }
        val read = QRCodeReader().decode(BinaryBitmap(HybridBinarizer(RGBLuminanceSource(image.width, image.height, pixels))))
        assertEquals("PF-T1:VUVD82DNHU", read.text)
        rule.onNodeWithText("VUVD82DNHU").assertExists()
    }

    private fun door() {
        val sent = SentCodes()
        val clock = CinemaClock { TODAY.atTime(19, 0) }
        val door = DoorViewModel(api, session, sent, clock)
        val desk = RewardDeskViewModel(api, session, sent, clock)
        val queue = BarQueueViewModel(api, session)
        val bar = BarScanViewModel(api, session)
        show { StaffScreen({}, { Scan.Read("PF-T1:VUVD82DNHU") }, door, desk, queue, bar) }
        waitForText("Escanear una entrada")
        rule.onNodeWithText("Escanear una entrada").performClick()
    }

    @Test fun door_saysHowManyCanEnter() {
        door()
        waitFor("Pueden pasar 3 personas")
        rule.onNodeWithText("Escanear otra").performClick()
    }

    @Test fun door_neverLooksValidWithoutConnection() {
        api.offline = true
        door()
        waitForText("Sin conexión")
        assertTrue(rule.onAllNodes(hasContentDescription("pasar", substring = true)).fetchSemanticsNodes().isEmpty())
    }

    @Test fun bar_deliversOnceWithADoubleTap() {
        val model = BarQueueViewModel(api, session)
        show { BarQueue(model) }
        waitFor("Entregar la compra")
        rule.onNodeWithContentDescription("Entregar la compra", substring = true).performTouchInput { doubleClick() }
        rule.waitUntil(5_000) { model.state.value.busy == null && api.delivered.isNotEmpty() }
        assertEquals(1, api.delivered.size)
    }

    @Test fun bar_scansThePurchaseAndDeliversWhatIsReady() {
        val sent = SentCodes()
        val clock = CinemaClock { TODAY.atTime(19, 0) }
        val door = DoorViewModel(api, session, sent, clock)
        val desk = RewardDeskViewModel(api, session, sent, clock)
        val queue = BarQueueViewModel(api, session)
        val bar = BarScanViewModel(api, session)
        show { StaffScreen({}, { Scan.Read("PF-S1:VUVD82DNHU") }, door, desk, queue, bar) }
        waitForText("Bar")
        rule.onNodeWithText("Bar").performClick()
        waitForText("Escanear una compra")
        rule.onNodeWithText("Escanear una compra").performClick()
        waitForText("Listo para entregar")
        rule.onNodeWithText("Entregar").performClick()
        rule.waitUntil(5_000) { queue.state.value.busy == null && api.delivered.isNotEmpty() }
        assertEquals(listOf("0a1b2c3d-x"), api.delivered)
    }

    @Test fun pickup_showsAQrTheBarCanRead() {
        val model = PickupViewModel(api, BarOrdersRepository(api, documents, session, scope)) { TODAY.atTime(19, 0) }
        show { PickupScreen(null, {}, { Scan.Cancelled }, model) {} }
        waitForText("Muéstralo en el bar")
        rule.onNodeWithText("VUVD82DNHU").assertExists()
        rule.onNodeWithText("Escanear el QR del bar").performScrollTo().assertExists()
    }

    @Test fun points_redeemsOnceAndOpensTheCode() {
        val opened = mutableListOf<Route>()
        val model = PointsViewModel(api, RedemptionsRepository(api, documents, session, scope), session)
        show { PointsScreen(opened::add, PaddingValues(), model) }
        waitForText("Combo de dulces")
        rule.onNodeWithText("Combo de dulces").performClick()
        waitForText("Canjear por 200 puntos")
        rule.onNodeWithText("Canjear por 200 puntos").performTouchInput { doubleClick() }
        rule.waitUntil(5_000) { opened.isNotEmpty() }
        assertEquals(listOf<Route>(RedemptionView("8EWAYP0T", 200)), opened)
        assertEquals(listOf(2), api.redeemed)
    }

    @Test fun preferences_saveOnEachTap() {
        val model = PreferencesViewModel(api, CatalogRepository(api, documents))
        show { PreferencesScreen({}, model) }
        waitForText("Promociones")
        rule.onNodeWithText("Promociones").performScrollTo().performClick().assertIsOn()
        rule.waitUntil(5_000) { api.preferences.isNotEmpty() }
        assertEquals(listOf(PreferencesUpdate(promotions = true)), api.preferences)
    }

    @Test fun reviews_nameTheReviewOnEachButton() {
        val opened = mutableListOf<Route>()
        val model = ReviewsViewModel(1, api, CatalogRepository(api, documents), session)
        show { ReviewsScreen(1, {}, opened::add, model) }
        waitFor("Editar tu reseña «Gran final»")
        rule.onNodeWithContentDescription("Editar tu reseña «Gran final»").performScrollTo().performClick()
        assertEquals(1, opened.size)
    }
}
