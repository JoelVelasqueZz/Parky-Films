@file:UseSerializers(DateSerializer::class, InstantSerializer::class)

package com.parkyfilms.core.demo

import com.parkyfilms.core.data.network.ParkyJson
import com.parkyfilms.core.model.*
import java.io.File
import java.time.Instant
import java.time.LocalDate
import kotlinx.serialization.Serializable
import kotlinx.serialization.UseSerializers

/** Todo lo que cambia al usar la demo. Vive en un archivo del teléfono y se va al desinstalar */
@Serializable
internal data class DemoState(
    val openedAt: Instant,
    val user: User,
    val account: Account,
    val moves: List<PointsMove> = emptyList(),
    val orders: List<DemoOrder> = emptyList(),
    val hold: DemoHold? = null,
    /** Por la clave del intento: repetirla nunca cobra dos veces */
    val payments: Map<String, Payment> = emptyMap(),
    val redemptions: List<Redemption> = emptyList(),
    val favorites: List<Int> = emptyList(),
    val reviews: List<Review> = emptyList(),
    val reactions: Map<Int, Reaction> = emptyMap(),
    val replies: List<OwnReply> = emptyList(),
    val giftYear: Int? = null,
    val lastId: Int = 1000,
) {
    /** El saldo es la suma de los movimientos: nunca se guarda aparte */
    val balance: Int get() = moves.sumOf { if (it.kind.adds) it.points else -it.points }

    fun move(kind: PointsKind, points: Int, concept: String, at: Instant): DemoState = if (points <= 0) this else copy(
        moves = moves + PointsMove(lastId + 1, kind, points, concept, at, balance + if (kind.adds) points else -points), lastId = lastId + 1,
    )

    fun replace(order: DemoOrder): DemoState = copy(orders = orders.map { if (it.id == order.id) order else it })
}

@Serializable
internal data class OwnReply(val reviewId: Int, val reply: Reply)

@Serializable
internal data class DemoHold(val id: String, val showtime: HeldShowtime, val endsAt: Instant, val seats: List<HeldSeat>, val expiresAt: Instant)

@Serializable
internal data class DemoOrder(
    val id: String,
    val code: String,
    val quote: Quote,
    val seatIds: List<Int>,
    val method: String,
    val createdAt: Instant,
    /** El día en que se retiran los snacks */
    val day: LocalDate,
    val startsAt: Instant? = null,
    val endsAt: Instant? = null,
    val pointsEarned: Int = 0,
    val refund: Double? = null,
) {
    val cancelled: Boolean get() = refund != null
    val hasSnacks: Boolean get() = quote.products.isNotEmpty()

    /** Nadie atiende en la demo: lo que ya pasó se da por usado y entregado */
    fun over(now: Instant): Boolean = (endsAt ?: day.plusDays(1).atStartOfDay(CINEMA_ZONE).toInstant()) <= now
    fun attended(now: Instant): Boolean = !cancelled && startsAt != null && startsAt <= now

    fun barState(now: Instant): BarOrderState = when {
        cancelled -> BarOrderState.CANCELLED
        over(now) -> BarOrderState.DELIVERED
        else -> BarOrderState.PAID
    }
}

internal class DemoStore(private val file: File, private val seed: () -> DemoState) {
    private var memory: DemoState? = null

    val state: DemoState get() = memory ?: (read() ?: seed().also(::write)).also { memory = it }

    /** Primero al disco: si no se pudo guardar, no pasó */
    fun update(next: DemoState) {
        write(next)
        memory = next
    }

    private fun read(): DemoState? = runCatching { ParkyJson.decodeFromString<DemoState>(file.readText()) }.getOrNull()

    /** Se escribe aparte y se cambia de golpe: un corte a la mitad no lo daña */
    private fun write(state: DemoState) {
        file.parentFile?.mkdirs()
        val draft = File(file.path + ".nuevo")
        draft.writeText(ParkyJson.encodeToString(state))
        if (!draft.renameTo(file)) {
            file.delete()
            check(draft.renameTo(file)) { "No se pudo guardar la demo" }
        }
    }
}
