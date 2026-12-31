@file:UseSerializers(DateSerializer::class, TimeSerializer::class, InstantSerializer::class)

package com.parkyfilms.core.model

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.UseSerializers

@Serializable
enum class TicketType {
    @SerialName("adulto") ADULT,
    @SerialName("nino") CHILD,
    @SerialName("tercera_edad") SENIOR,
    @SerialName("discapacidad") DISABILITY,
}

@Serializable
data class SeatRequest(
    @SerialName("asientoId") val seatId: Int,
    @SerialName("tipoEntrada") val type: TicketType,
)

@Serializable
data class HoldRequest(
    @SerialName("funcionId") val showtimeId: String,
    @SerialName("asientos") val seats: List<SeatRequest>,
)

@Serializable
data class HeldShowtime(
    val id: String,
    @SerialName("fecha") val date: LocalDate,
    @SerialName("hora") val time: LocalTime,
    @SerialName("sala") val room: String,
    @SerialName("formato") val format: String,
    @SerialName("idioma") val language: String? = null,
    @SerialName("peliculaId") val movieId: Int,
    @SerialName("peliculaTitulo") val movieTitle: String,
    @SerialName("peliculaPoster") val poster: String? = null,
)

@Serializable
data class HeldSeat(
    @SerialName("asientoId") val seatId: Int,
    @SerialName("asiento") val name: String,
    @SerialName("esVip") val vip: Boolean = false,
    @SerialName("tipoEntrada") val type: TicketType = TicketType.ADULT,
    @SerialName("precio") val price: Double,
)

@Serializable
enum class HoldState {
    @SerialName("activa") ACTIVE,
    @SerialName("en_pago") PAYING,
}

/** Los asientos apartados. El tiempo lo marca el servidor */
@Serializable
data class Hold(
    val id: String,
    @SerialName("estado") val state: HoldState = HoldState.ACTIVE,
    @SerialName("vence") val expiresAt: Instant,
    @SerialName("horaServidor") val serverTime: Instant,
    @SerialName("funcion") val showtime: HeldShowtime,
    @SerialName("asientos") val seats: List<HeldSeat>,
)

/** Un producto elegido. Nunca lleva precio */
@Serializable
data class CartLine(
    @SerialName("productoId") val productId: Int,
    @SerialName("cantidad") val quantity: Int,
    @SerialName("tamanoId") val sizeId: Int? = null,
    @SerialName("extrasIds") val extraIds: List<Int> = emptyList(),
    @SerialName("notas") val notes: String = "",
) {
    fun sameChoice(other: CartLine): Boolean = copy(quantity = 0) == other.copy(quantity = 0)
}

@Serializable
data class Purchase(
    @SerialName("reservaId") val holdId: String? = null,
    @SerialName("productos") val products: List<CartLine> = emptyList(),
    @SerialName("puntos") val points: Int = 0,
    /** El día en que se retira un pedido solo de snacks */
    @SerialName("retiro") val pickup: LocalDate? = null,
)

@Serializable
data class QuotedTicket(
    @SerialName("asiento") val seat: String,
    @SerialName("esVip") val vip: Boolean = false,
    @SerialName("tipoEntrada") val type: TicketType = TicketType.ADULT,
    @SerialName("precio") val price: Double,
    /** Con su tarifa, sin promociones */
    @SerialName("precioNormal") val normalPrice: Double = price,
)

@Serializable
data class QuotedProduct(
    @SerialName("productoId") val productId: Int,
    @SerialName("nombre") val name: String,
    @SerialName("imagen") val image: String? = null,
    @SerialName("cantidad") val quantity: Int,
    @SerialName("tamano") val size: ProductOption? = null,
    val extras: List<ProductOption> = emptyList(),
    @SerialName("notas") val notes: String? = null,
    val subtotal: Double,
    @SerialName("subtotalNormal") val normalSubtotal: Double = subtotal,
)

@Serializable
data class QuotedPoints(
    @SerialName("disponibles") val available: Int,
    @SerialName("maximo") val max: Int,
    @SerialName("usados") val used: Int,
    @SerialName("descuento") val discount: Double,
    @SerialName("porGanar") val toEarn: Int,
    /** Cuánto descuenta usar el máximo */
    @SerialName("valorMaximo") val maxValue: Double = 0.0,
)

@Serializable
data class Quote(
    @SerialName("funcion") val showtime: HeldShowtime? = null,
    @SerialName("entradas") val tickets: List<QuotedTicket> = emptyList(),
    @SerialName("productos") val products: List<QuotedProduct> = emptyList(),
    val subtotal: Double,
    @SerialName("cargoServicio") val serviceFee: Double,
    @SerialName("impuestos") val taxes: Double,
    @SerialName("totalSinDescuento") val totalBeforeDiscount: Double,
    @SerialName("puntos") val points: QuotedPoints,
    val total: Double,
    /** Sobre $50 la factura necesita datos */
    @SerialName("pideFacturacion") val needsBilling: Boolean = false,
    @SerialName("promociones") val savings: List<Saving> = emptyList(),
)

@Serializable
data class TestCard(
    val id: String,
    @SerialName("nombre") val name: String,
    @SerialName("descripcion") val description: String,
)

@Serializable
data class CheckoutOptions(@SerialName("tarjetas") val cards: List<TestCard> = emptyList())

@Serializable
enum class PaymentMethod {
    @SerialName("tarjeta") CARD,
    @SerialName("puntos") POINTS,
}

@Serializable
enum class DocumentType {
    @SerialName("cedula") CEDULA,
    @SerialName("ruc") RUC,
    @SerialName("pasaporte") PASSPORT,
}

@Serializable
data class Billing(
    @SerialName("documentoTipo") val documentType: DocumentType,
    @SerialName("documento") val document: String,
    @SerialName("nombre") val name: String,
    @SerialName("direccion") val address: String? = null,
)

@Serializable
data class Customer(@SerialName("nombre") val name: String, val email: String)

@Serializable
data class PaymentRequest(
    /** La misma clave nunca cobra dos veces */
    @SerialName("clave") val key: String,
    @SerialName("metodo") val method: PaymentMethod,
    @SerialName("tarjeta") val card: String? = null,
    /** El total que se mostró: si cambió, el servidor avisa en vez de cobrar */
    @SerialName("totalEsperado") val expectedTotal: Double,
    @SerialName("cliente") val customer: Customer,
    @SerialName("facturacion") val billing: Billing? = null,
    @SerialName("reservaId") val holdId: String? = null,
    @SerialName("productos") val products: List<CartLine> = emptyList(),
    @SerialName("puntos") val points: Int = 0,
    @SerialName("retiro") val pickup: LocalDate? = null,
    /** Una guardada en la cuenta, en vez de [card] */
    @SerialName("tarjetaId") val savedCard: Int? = null,
)

@Serializable
enum class PaymentState {
    @SerialName("esperando") WAITING,
    @SerialName("en_proceso") PROCESSING,
    @SerialName("aprobado") APPROVED,
    @SerialName("rechazado") REJECTED,
    @SerialName("sin_respuesta") NO_RESPONSE,
    @SerialName("cancelado") CANCELLED,
}

@Serializable
data class Payment(
    @SerialName("clave") val key: String,
    @SerialName("estado") val state: PaymentState,
    val total: Double = 0.0,
    @SerialName("motivo") val reason: String? = null,
    @SerialName("ordenId") val orderId: String? = null,
    @SerialName("puntosGanados") val pointsEarned: Int = 0,
    /** A dónde va el comprobante, si el servidor envía correos */
    @SerialName("correo") val receiptTo: String? = null,
)
