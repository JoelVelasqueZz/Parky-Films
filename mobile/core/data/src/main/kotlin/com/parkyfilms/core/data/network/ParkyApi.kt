package com.parkyfilms.core.data.network

import com.parkyfilms.core.model.*
import kotlinx.serialization.Serializable
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Query

/** La respuesta entera, para cuando `data` puede faltar */
@Serializable
data class Envelope<T>(val data: T? = null)

@Serializable
data class Pagination(val page: Int = 1, val hasMore: Boolean = false, val totalPages: Int = 1) {
    /** Unas rutas dicen si hay más y otras cuántas páginas son */
    val more: Boolean get() = hasMore || page < totalPages
}

@Serializable
data class Page<T>(val data: List<T>, val pagination: Pagination = Pagination())

@Serializable
data class ReviewPage(val data: ReviewList, val pagination: Pagination = Pagination())

/**
 * Todo lo que la app le pide a Parky Films. Un fallo llega como [ApiException] si el servidor
 * respondió, o como IOException si no hubo respuesta: [toFailure] los traduce.
 */
interface ParkyApi {
    // Cartelera
    @GET("movies/") suspend fun movies(): List<Movie>
    /** Hasta 8, elegidas por el servidor para quien pregunta */
    @GET("movies/recommendations") suspend fun recommendations(): List<Movie>
    @GET("functions/") suspend fun showtimes(): List<Showtime>
    @GET("functions/movie/{id}") suspend fun showtimesOf(@Path("id") movieId: Int): List<Showtime>
    @GET("coming-soon/") suspend fun upcoming(): List<UpcomingMovie>
    @GET("functions/catalog") suspend fun catalogInfo(): CatalogInfo
    @GET("functions/{id}") suspend fun showtime(@Path("id") id: String): ShowtimeDetail
    @GET("functions/{id}/seats") suspend fun seats(@Path("id") showtimeId: String): List<Seat>
    @GET("bar/") suspend fun products(): List<Product>
    /** Las que se pueden usar ahora */
    @GET("promotions/") suspend fun promotions(): List<Promotion>
    @GET("config/tarifas") suspend fun rates(): Rates
    @GET("legal/") suspend fun legal(): Legal

    // Acceso
    @GET("auth/providers") suspend fun providers(): Providers
    @POST("auth/register") suspend fun register(@Body body: RegisterRequest): SessionResponse
    @POST("auth/login") suspend fun login(@Body body: LoginRequest): SessionResponse
    @POST("auth/google/nonce") suspend fun googleNonce(): GoogleNonce
    @POST("auth/google/token") suspend fun googleToken(@Body body: GoogleToken): SessionResponse
    @POST("auth/forgot-password") suspend fun forgotPassword(@Body body: EmailRequest)
    @GET("auth/verify") suspend fun verify(): Verified
    @POST("auth/logout") suspend fun logout()
    @PUT("auth/change-password") suspend fun changePassword(@Body body: PasswordChange)

    // Compra
    @GET("holds/current") suspend fun currentHold(): Envelope<Hold>
    @POST("holds/") suspend fun reserve(@Body body: HoldRequest): Hold
    @DELETE("holds/{id}") suspend fun release(@Path("id") holdId: String)
    @GET("checkout/options") suspend fun checkoutOptions(): CheckoutOptions
    @POST("checkout/quote") suspend fun quote(@Body body: Purchase): Quote
    @POST("checkout/payments") suspend fun pay(@Body body: PaymentRequest): Payment
    @GET("checkout/payments/{key}") suspend fun payment(@Path("key") key: String): Payment

    // Compras hechas
    @GET("orders/") suspend fun orders(@Query("tipo") kind: String, @Query("page") page: Int, @Query("limit") limit: Int): Page<OrderSummary>
    @GET("orders/tickets") suspend fun tickets(): List<Ticket>
    @GET("orders/{id}") suspend fun order(@Path("id") id: String): OrderDetail
    @GET("orders/{id}/cancellation") suspend fun cancellation(@Path("id") id: String): Cancellation
    @POST("orders/{id}/cancel") suspend fun cancel(@Path("id") id: String, @Body body: CancelRequest)
    @POST("orders/{id}/change-response") suspend fun answerChange(@Path("id") id: String, @Body body: ChangeAnswer)
    @GET("bar-orders/mine") suspend fun barOrders(): List<BarOrder>
    @POST("bar-orders/request") suspend fun requestBarOrders(@Body body: BarRequest)

    // Personal del cine
    @GET("tickets/today") suspend fun todayShows(): List<TodayShow>
    @POST("tickets/validate") suspend fun validateTicket(@Body body: CodeRequest): TicketCheck
    @PATCH("rewards/use/{code}") suspend fun useReward(@Path("code") code: String): Delivery
    @GET("bar-orders/") suspend fun barQueue(): List<BarOrder>
    /** Empieza lo que toca hoy. Repetirlo solo dice en qué va */
    @POST("bar-orders/scan") suspend fun scanBarOrder(@Body body: CodeRequest): BarCheck
    /** Solo desde el paso anterior: si no, 409 */
    @PATCH("bar-orders/{id}") suspend fun advanceBarOrder(@Path("id") orderId: String, @Body body: BarAdvance)

    // Cuenta
    @GET("account/") suspend fun account(): Account
    @POST("account/cards") suspend fun addCard(@Body body: NewCard)
    @DELETE("account/cards/{id}") suspend fun removeCard(@Path("id") id: Int)
    @PUT("account/billing") suspend fun saveBilling(@Body body: BillingUpdate)
    @PUT("account/preferences") suspend fun savePreferences(@Body body: PreferencesUpdate)
    @PUT("account/") suspend fun updateAccount(@Body body: AccountUpdate)
    @PUT("users/{id}") suspend fun updateUser(@Path("id") id: Int, @Body body: UserUpdate): User
    @POST("account/acceptances") suspend fun acceptTerms(@Body body: TermsAcceptance)
    @POST("account/delete") suspend fun deleteAccount(@Body body: DeleteAccountRequest)

    // Puntos
    @GET("points/") suspend fun points(): Points
    @GET("points/history") suspend fun pointsHistory(@Query("page") page: Int, @Query("limit") limit: Int): Page<PointsMove>
    /** En la semana del cumpleaños, pedirlo entrega el regalo */
    @GET("account/level") suspend fun level(): Level
    @GET("rewards/") suspend fun rewards(): List<Reward>
    @GET("rewards/my/redemptions?incluirUsados=true") suspend fun redemptions(): List<Redemption>
    @POST("rewards/redeem/{id}") suspend fun redeem(@Path("id") rewardId: Int): Redeemed

    // Favoritas y reseñas
    @GET("favorites/") suspend fun favorites(): List<Favorite>
    @POST("favorites/") suspend fun addFavorite(@Body body: FavoriteRequest)
    @DELETE("favorites/{id}") suspend fun removeFavorite(@Path("id") movieId: Int)
    @GET("comments/movie/{id}/with-reactions") suspend fun reviews(@Path("id") movieId: Int, @Query("page") page: Int, @Query("limit") limit: Int): ReviewPage
    @GET("comments/user/my-comments-with-reactions") suspend fun myReviews(@Query("page") page: Int, @Query("limit") limit: Int): Page<Review>
    @POST("comments/") suspend fun publishReview(@Body body: NewReview)
    @PUT("comments/{id}") suspend fun updateReview(@Path("id") id: Int, @Body body: ReviewUpdate)
    @DELETE("comments/{id}") suspend fun removeReview(@Path("id") id: Int)
    /** Repetir la misma la quita */
    @POST("comments/{id}/reactions") suspend fun react(@Path("id") reviewId: Int, @Body body: ReactionRequest): ReactionResult
    @GET("comments/{id}/replies") suspend fun replies(@Path("id") reviewId: Int, @Query("page") page: Int, @Query("limit") limit: Int): Page<Reply>
    @POST("comments/{id}/replies") suspend fun reply(@Path("id") reviewId: Int, @Body body: ReplyRequest)
    @DELETE("comments/replies/{id}") suspend fun removeReply(@Path("id") id: Int)

    // Ayuda
    @GET("support/mine") suspend fun supportRequests(): List<SupportCase>
    @POST("support/") suspend fun support(@Body body: SupportRequest)
}
