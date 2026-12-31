package com.parkyfilms.app.navigation

import androidx.navigation3.runtime.NavKey
import kotlinx.serialization.Serializable

@Serializable
sealed interface Route : NavKey

/** Las pestañas de la barra inferior */
@Serializable data object Billboard : Route
@Serializable data object Snacks : Route
@Serializable data object Rewards : Route
@Serializable data object Profile : Route

@Serializable data object Search : Route
@Serializable data class MovieDetail(val id: Int) : Route
/** Las reseñas de una película */
@Serializable data class Reviews(val movieId: Int) : Route
@Serializable data class UpcomingDetail(val id: Int) : Route
@Serializable data class Seats(val showtimeId: String) : Route
@Serializable data object SnackStep : Route
@Serializable data object Checkout : Route

/** [pointsEarned] y [receiptTo], el correo del comprobante: solo al terminar de comprar */
@Serializable data class TicketView(val orderId: String, val pointsEarned: Int? = null, val receiptTo: String? = null) : Route
@Serializable data class OrderView(val orderId: String, val pointsEarned: Int? = null, val receiptTo: String? = null) : Route
@Serializable data object History : Route
/** [orderId]: la compra desde la que se llegó */
@Serializable data class Pickup(val orderId: String? = null) : Route

/** [pointsUsed]: solo al terminar de canjear */
@Serializable data class RedemptionView(val code: String, val pointsUsed: Int? = null) : Route
@Serializable data object Redemptions : Route
@Serializable data object PointsHistory : Route

@Serializable data object Personal : Route
@Serializable data object PaymentData : Route
@Serializable data object Favorites : Route
@Serializable data object MyReviews : Route

/** Con [reviewId] se cambia una que ya existe; lo demás es lo que decía */
@Serializable data class ReviewForm(val movieId: Int, val reviewId: Int? = null, val rating: Int = 0, val title: String = "", val text: String = "") : Route
@Serializable data object PreferenceSettings : Route
@Serializable data object ChangePassword : Route
@Serializable data object ReminderSettings : Route
@Serializable data object DeleteAccount : Route
@Serializable data object Support : Route
@Serializable data object Questions : Route

/** Modo empleado */
@Serializable data object Staff : Route

@Serializable data object Login : Route
@Serializable data object Register : Route
@Serializable data object ForgotPassword : Route
@Serializable data class LegalText(val privacy: Boolean) : Route

/** Pantallas para entrar: al terminar se cierran juntas */
val NavKey.isAccess: Boolean get() = this is Login || this is Register || this is ForgotPassword

/** Pantallas con datos de una cuenta */
val NavKey.isPrivate: Boolean
    get() = this is SnackStep || this is Checkout || this is TicketView || this is OrderView || this is History || this is Pickup || this is RedemptionView || this is Redemptions || this is PointsHistory ||
        this is Personal || this is PaymentData || this is PreferenceSettings || this is Favorites || this is MyReviews || this is ReviewForm || this is ChangePassword || this is ReminderSettings || this is DeleteAccount || isStaff

/** Pantallas del personal del cine */
val NavKey.isStaff: Boolean get() = this is Staff

/** Pantallas que empiezan con la sala: arriba, íconos claros */
val NavKey.darkTop: Boolean get() = this is Billboard || this is MovieDetail || this is UpcomingDetail || darkAll

/** Pantallas que son toda sala */
val NavKey.darkAll: Boolean get() = isPurchase || this is TicketView || this is RedemptionView

/** Los pasos de una compra: al pagar se cierran juntos */
val NavKey.isPurchase: Boolean get() = this is Seats || this is SnackStep || this is Checkout

val TABS: List<Route> = listOf(Billboard, Snacks, Rewards, Profile)
