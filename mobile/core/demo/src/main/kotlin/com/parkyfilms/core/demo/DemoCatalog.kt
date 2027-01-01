@file:UseSerializers(DateSerializer::class, TimeSerializer::class)

package com.parkyfilms.core.demo

import com.parkyfilms.core.data.network.ParkyJson
import com.parkyfilms.core.model.*
import java.time.LocalDate
import java.time.LocalTime
import kotlin.random.Random
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.UseSerializers
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement

/** Lo que trae `demo.json`, que sale de la API real con `exportar.mjs` */
@Serializable
internal data class DemoData(
    @SerialName("peliculas") val movies: List<Movie>,
    @SerialName("estrenos") val upcoming: List<UpcomingMovie>,
    @SerialName("funciones") val slots: List<Slot>,
    @SerialName("salas") val rooms: List<Room>,
    @SerialName("productos") val products: List<Product>,
    @SerialName("promociones") val promotions: List<DemoPromotion>,
    @SerialName("tarifas") val settings: JsonObject,
    @SerialName("catalogo") val info: CatalogInfo,
    @SerialName("tarjetas") val cards: List<TestCard>,
    @SerialName("recompensas") val rewards: List<DemoReward>,
    @SerialName("niveles") val levels: List<LevelTier>,
    val legal: Legal,
    @SerialName("resenas") val reviews: List<DemoReview>,
)

/** Una función que se repite cada semana. [weekday]: 1 lunes … 7 domingo */
@Serializable
internal data class Slot(
    @SerialName("dia") val weekday: Int,
    @SerialName("peliculaId") val movieId: Int,
    @SerialName("hora") val time: LocalTime,
    @SerialName("horaFin") val endTime: LocalTime,
    @SerialName("sala") val room: String,
    @SerialName("precio") val price: Double,
    @SerialName("formato") val format: String,
    @SerialName("idioma") val language: String,
)

@Serializable
internal data class Room(
    @SerialName("nombre") val name: String,
    @SerialName("filas") val rows: Int,
    @SerialName("porFila") val width: Int,
    @SerialName("filasVip") val vipRows: Int,
)

@Serializable
internal data class DemoPromotion(
    @SerialName("clave") val key: String,
    @SerialName("tipo") val kind: String,
    @SerialName("nombre") val name: String,
    @SerialName("resumen") val summary: String,
    @SerialName("descripcion") val description: String,
    @SerialName("dias") val days: List<Int>? = null,
    @SerialName("productoId") val productId: Int? = null,
)

@Serializable
internal data class DemoReward(
    val id: Int,
    @SerialName("nombre") val name: String,
    @SerialName("descripcion") val description: String,
    @SerialName("puntosRequeridos") val points: Int,
    @SerialName("imagenUrl") val image: String,
    @SerialName("stock") val stock: Int,
    @SerialName("validezDias") val validDays: Int,
    @SerialName("limitePorUsuario") val limit: Int,
)

@Serializable
internal data class DemoReview(
    val id: Int,
    @SerialName("usuarioId") val authorId: Int,
    @SerialName("usuarioNombre") val author: String,
    @SerialName("peliculaId") val movieId: Int,
    @SerialName("titulo") val title: String,
    @SerialName("contenido") val text: String,
    @SerialName("puntuacion") val rating: Int,
    /** Contados desde que se abrió la demo por primera vez */
    @SerialName("diasAtras") val daysAgo: Long,
    @SerialName("totalLikes") val likes: Int,
    @SerialName("totalDislikes") val dislikes: Int,
    @SerialName("respuestas") val replies: List<DemoReply>,
)

@Serializable
internal data class DemoReply(
    val id: Int,
    @SerialName("usuarioId") val authorId: Int,
    @SerialName("usuarioNombre") val author: String,
    @SerialName("contenido") val text: String,
)

/** Los ajustes que la app no necesita, pero sí quien calcula los precios */
@Serializable
internal data class PriceSettings(
    @SerialName("precioVipMultiplicador") val vipMultiplier: Double,
    @SerialName("diaBarato") val cheapDay: Int,
    @SerialName("diaBaratoDescuento") val cheapDayPercent: Int,
)

/** Una función concreta. Su identificador dice el día y cuál de la semana es */
internal data class Show(val slot: Slot, val index: Int, val date: LocalDate) {
    val id: String get() = "$date.$index"
    val startsAt get() = date.atTime(slot.time)
    /** Las de la noche terminan al día siguiente */
    val endsAt get() = date.plusDays(if (slot.endTime < slot.time) 1 else 0).atTime(slot.endTime)
}

internal class DemoCatalog(json: String) {
    val data: DemoData = ParkyJson.decodeFromString(json)
    val rates: Rates = ParkyJson.decodeFromJsonElement(data.settings)
    val prices: PriceSettings = ParkyJson.decodeFromJsonElement(data.settings)

    fun movie(id: Int): Movie? = data.movies.find { it.id == id }

    /** La cartelera es la misma cada semana: así nunca se queda sin funciones */
    fun shows(date: LocalDate): List<Show> =
        data.slots.withIndex().filter { it.value.weekday == date.dayOfWeek.value }.map { Show(it.value, it.index, date) }

    fun show(id: String): Show? {
        val date = runCatching { LocalDate.parse(id.substringBefore('.')) }.getOrNull() ?: return null
        val slot = id.substringAfter('.').toIntOrNull() ?: return null
        return shows(date).find { it.index == slot }
    }

    /** El plano de la sala. Lo vendido a otras personas se inventa, siempre igual para la misma función */
    fun seats(show: Show): List<Seat> {
        val room = data.rooms.first { it.name == show.slot.room }
        val random = Random(show.id.hashCode())
        val demand = (if (show.slot.time >= LocalTime.of(17, 0)) 0.5 else 0.25) + random.nextDouble(-0.15, 0.2)
        return (0 until room.rows).flatMap { row ->
            val vip = row >= room.rows - room.vipRows
            val offset = random.nextInt(2)
            // Casi todo el mundo va en pareja, y el centro se llena antes
            val pairs = List(room.width / 2 + 2) { random.nextDouble() }
            (1..room.width).map { number ->
                val side = kotlin.math.abs(number - (room.width + 1) / 2.0) / room.width
                Seat(
                    id = row * 100 + number, row = ('A' + row).toString(), number = number, vip = vip,
                    sold = pairs[(number + offset) / 2] < demand * (1.25 - side),
                    price = if (vip) Math.round(show.slot.price * prices.vipMultiplier * 100) / 100.0 else show.slot.price,
                )
            }
        }
    }
}
