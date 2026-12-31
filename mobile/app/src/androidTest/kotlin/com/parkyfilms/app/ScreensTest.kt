package com.parkyfilms.app

import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTouchInput
import com.google.zxing.BinaryBitmap
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import com.parkyfilms.app.booking.CheckoutScreen
import com.parkyfilms.app.booking.CheckoutViewModel
import com.parkyfilms.app.booking.SeatsScreen
import com.parkyfilms.app.booking.SeatsViewModel
import com.parkyfilms.app.common.CinemaClock
import com.parkyfilms.app.tickets.Reminders
import com.parkyfilms.app.tickets.TicketScreen
import com.parkyfilms.app.tickets.TicketViewModel
import com.parkyfilms.core.data.account.AccountRepository
import com.parkyfilms.core.data.booking.CartStore
import com.parkyfilms.core.data.booking.HoldStore
import com.parkyfilms.core.data.booking.PaymentFlow
import com.parkyfilms.core.data.catalog.CatalogRepository
import com.parkyfilms.core.data.info.InfoRepository
import com.parkyfilms.core.data.orders.TicketsRepository
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.model.Cancellation
import com.parkyfilms.core.model.Payment
import com.parkyfilms.core.model.PaymentState
import com.parkyfilms.core.model.Ticket
import com.parkyfilms.core.model.User
import java.time.Instant
import java.time.LocalTime
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test

/** Las tres pantallas que no pueden fallar, sin red y con la revisión de accesibilidad de Android en cada toque */
class ScreensTest {
    @get:Rule val rule = createAndroidComposeRule<ComponentActivity>()

    private class CinemaApi : BookingApi() {
        val ticket = Ticket("o1", "VUVD82DNHU", "Duna", null, TODAY, LocalTime.of(19, 50), "Sala 4", listOf("A1", "A2"), Instant.now().plusSeconds(7200), format = "2D", language = "doblada")
        override suspend fun tickets() = answer(listOf(ticket))
        override suspend fun cancellation(id: String) = answer(Cancellation(false))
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
        show { TicketScreen("o1", null, {}, {}, {}, model) }
        waitFor("Código QR de tu entrada")
        val qr = rule.onNode(hasContentDescription("Código QR de tu entrada", substring = true) and SemanticsMatcher.expectValue(SemanticsProperties.Role, Role.Image))
        val image = qr.performScrollTo().captureToImage().asAndroidBitmap()
        val pixels = IntArray(image.width * image.height).also { image.getPixels(it, 0, image.width, 0, 0, image.width, image.height) }
        val read = QRCodeReader().decode(BinaryBitmap(HybridBinarizer(RGBLuminanceSource(image.width, image.height, pixels))))
        assertEquals("PF-T1:VUVD82DNHU", read.text)
        rule.onNodeWithText("VUVD82DNHU").assertExists()
    }
}
