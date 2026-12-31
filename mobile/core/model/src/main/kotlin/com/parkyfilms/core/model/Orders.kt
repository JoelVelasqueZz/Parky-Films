@file:UseSerializers(DateSerializer::class, TimeSerializer::class, InstantSerializer::class)

package com.parkyfilms.core.model

import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.UseSerializers

enum class OrderKind(val id: String) { TICKETS("entradas"), SNACKS("bar") }

@Serializable
enum class OrderState {
    @SerialName("completada") COMPLETED,
    @SerialName("pendiente") PENDING,
    @SerialName("cancelada") CANCELLED,
    @SerialName("reembolsada") REFUNDED,
}

/** Una entrada vigente, con lo necesario para mostrarla sin conexión */
@Serializable
data class Ticket(
    @SerialName("ordenId") val orderId: String,
    /** Es también el contenido del QR, con el prefijo de [qrContent] */
    @SerialName("codigoEntrada") val code: String,
    @SerialName("peliculaTitulo") val movieTitle: String,
    @SerialName("peliculaPoster") val poster: String? = null,
    @SerialName("fecha") val date: LocalDate,
    @SerialName("hora") val time: LocalTime,
    @SerialName("sala") val room: String,
    @SerialName("asientos") val seats: List<String>,
    @SerialName("empiezaEn") val startsAt: Instant,
    @SerialName("usadaEn") val usedAt: Instant? = null,
    @SerialName("formato") val format: String? = null,
    @SerialName("idioma") val language: String? = null,
    /** El cine movió la función y falta que la persona diga si le sirve */
    @SerialName("cambioPendiente") val changePending: Boolean = false,
    /** Con el mismo código se retiran en el bar */
    @SerialName("snacksPorRetirar") val snacksToCollect: Boolean = false,
) {
    val qrContent: String get() = "PF-T1:$code"
}

@Serializable
data class OrderSummary(
    val id: String,
    val total: Double,
    @SerialName("estado") val state: OrderState,
    @SerialName("fechaCreacion") val createdAt: Instant,
    @SerialName("totalEntradas") val ticketCount: Int = 0,
    @SerialName("totalProductosBar") val productCount: Int = 0,
    @SerialName("peliculaTitulo") val movieTitle: String? = null,
    @SerialName("peliculaPoster") val poster: String? = null,
    @SerialName("funcionFecha") val date: LocalDate? = null,
    @SerialName("funcionHora") val time: LocalTime? = null,
    @SerialName("funcionSala") val room: String? = null,
    @SerialName("productos") val products: String? = null,
    @SerialName("imagenes") val images: List<String> = emptyList(),
    @SerialName("porAsistir") val upcoming: Boolean = false,
    @SerialName("cambioPendiente") val changePending: Boolean = false,
)

@Serializable
data class OrderTicketItem(
    val id: Int,
    @SerialName("peliculaTitulo") val movieTitle: String,
    @SerialName("peliculaPoster") val poster: String? = null,
    @SerialName("funcionSala") val room: String? = null,
    @SerialName("funcionFecha") val date: LocalDate? = null,
    @SerialName("funcionHora") val time: LocalTime? = null,
    @SerialName("cantidad") val quantity: Int,
    val subtotal: Double,
    @SerialName("asientosSeleccionados") val seats: List<String> = emptyList(),
    @SerialName("tipoEntrada") val type: TicketType = TicketType.ADULT,
)

@Serializable
data class OrderProductItem(
    val id: Int,
    @SerialName("productoNombre") val name: String,
    @SerialName("productoImagen") val image: String? = null,
    @SerialName("cantidad") val quantity: Int,
    val subtotal: Double,
    @SerialName("tamanoSeleccionado") val size: ProductOption? = null,
    @SerialName("extrasSeleccionados") val extras: List<ProductOption>? = null,
    @SerialName("notas") val notes: String? = null,
)

@Serializable
data class ScheduleSlot(
    @SerialName("fecha") val date: LocalDate,
    @SerialName("hora") val time: LocalTime,
    @SerialName("sala") val room: String,
)

/** El cine movió la función. [answer] es nulo mientras falte responder */
@Serializable
data class ShowtimeChange(
    @SerialName("respuesta") val answer: String? = null,
    @SerialName("antes") val before: ScheduleSlot,
    @SerialName("despues") val after: ScheduleSlot,
    @SerialName("motivo") val reason: String? = null,
)

@Serializable
data class BarPickup(
    @SerialName("estado") val state: BarOrderState,
    @SerialName("dia") val day: LocalDate,
)

@Serializable
data class OrderDetail(
    val id: String,
    val total: Double,
    val subtotal: Double,
    @SerialName("impuestos") val taxes: Double = 0.0,
    @SerialName("cargoServicio") val serviceFee: Double = 0.0,
    @SerialName("metodoPago") val method: String,
    @SerialName("estado") val state: OrderState,
    @SerialName("fechaCreacion") val createdAt: Instant,
    @SerialName("puntosUsados") val pointsUsed: Int = 0,
    @SerialName("descuentoPuntos") val pointsDiscount: Double = 0.0,
    @SerialName("reembolsoMonto") val refund: Double? = null,
    @SerialName("reembolsoEstado") val refundState: String? = null,
    @SerialName("codigoEntrada") val code: String? = null,
    @SerialName("canceladaPorCine") val cancelledByCinema: Boolean = false,
    @SerialName("itemsPeliculas") val tickets: List<OrderTicketItem> = emptyList(),
    @SerialName("itemsBar") val products: List<OrderProductItem> = emptyList(),
    @SerialName("cambio") val change: ShowtimeChange? = null,
    @SerialName("pedidoBar") val barOrder: BarPickup? = null,
    @SerialName("promociones") val savings: List<Saving> = emptyList(),
)

/** Lo que pasa al cancelar, para mostrarlo antes de confirmar */
@Serializable
data class Cancellation(
    @SerialName("permitida") val allowed: Boolean,
    @SerialName("motivo") val reason: String? = null,
    @SerialName("limite") val deadline: Instant? = null,
    @SerialName("minutosAntes") val minutesBefore: Int = 60,
    @SerialName("reembolso") val refund: Double = 0.0,
    @SerialName("puntosDevueltos") val pointsReturned: Int = 0,
    @SerialName("puntosRetirados") val pointsRemoved: Int = 0,
    @SerialName("puntosFaltantes") val pointsMissing: Int = 0,
    @SerialName("valorFaltantes") val missingValue: Double = 0.0,
)

@Serializable
data class BarOrder(
    @SerialName("ordenId") val orderId: String,
    @SerialName("estado") val state: BarOrderState,
    @SerialName("dia") val day: LocalDate,
    @SerialName("productos") val products: String,
    @SerialName("imagenes") val images: List<String> = emptyList(),
    /** Lo que lee el personal para empezarlo. `null` cuando ya no queda nada por retirar */
    val qr: String? = null,
    @SerialName("entregadoEn") val deliveredAt: Instant? = null,
) {
    /** Se puede escribir a mano: lo que va detrás de la marca del QR */
    val code: String? get() = qr?.substringAfter(':')

    /** Por el que se identifica en el mostrador */
    val number: String get() = orderNumber(orderId)
}

/** Lo que se dice de una compra: el principio de su identificador */
fun orderNumber(orderId: String): String = orderId.take(8)

/** Pide que preparen lo de hoy. [code]: el de la pantalla del bar, que cambia cada 30 segundos */
@Serializable
data class BarRequest(@SerialName("codigo") val code: String)

/** [expectedRefund]: el reembolso que se mostró. Si cambió, el servidor no cancela y avisa */
@Serializable
data class CancelRequest(@SerialName("reembolsoEsperado") val expectedRefund: Double)

@Serializable
data class ChangeAnswer(@SerialName("respuesta") val answer: String) {
    companion object {
        val ACCEPT = ChangeAnswer("aceptar")
        val REFUND = ChangeAnswer("reembolso")
    }
}
