package com.parkyfilms.core.demo

import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.model.*

/** Lo que la demo no tiene: cuentas, contraseñas, soporte y el personal del cine. La app tampoco muestra cómo llegar */
internal abstract class NotInDemo : ParkyApi {
    private fun full(): Nothing = throw rejected("Esto está en la versión completa de Parky Films", "NOT_IN_DEMO", 403)

    override suspend fun register(body: RegisterRequest): SessionResponse = full()
    override suspend fun login(body: LoginRequest): SessionResponse = full()
    override suspend fun googleNonce(): GoogleNonce = full()
    override suspend fun googleToken(body: GoogleToken): SessionResponse = full()
    override suspend fun forgotPassword(body: EmailRequest): Unit = full()
    override suspend fun changePassword(body: PasswordChange): Unit = full()
    override suspend fun deleteAccount(body: DeleteAccountRequest): Unit = full()
    override suspend fun support(body: SupportRequest): Unit = full()
    override suspend fun answerChange(id: String, body: ChangeAnswer): Unit = full()
    override suspend fun requestBarOrders(body: BarRequest): Unit = full()
    override suspend fun todayShows(): List<TodayShow> = full()
    override suspend fun validateTicket(body: CodeRequest): TicketCheck = full()
    override suspend fun useReward(code: String): Delivery = full()
    override suspend fun barQueue(): List<BarOrder> = full()
    override suspend fun scanBarOrder(body: CodeRequest): BarCheck = full()
    override suspend fun advanceBarOrder(orderId: String, body: BarAdvance): Unit = full()

    override suspend fun providers(): Providers = Providers(google = false)
    override suspend fun supportRequests(): List<SupportCase> = emptyList()
    override suspend fun acceptTerms(body: TermsAcceptance) = Unit
    override suspend fun logout() = Unit
}
