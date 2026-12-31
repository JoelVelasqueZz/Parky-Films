@file:UseSerializers(InstantSerializer::class)

package com.parkyfilms.core.model

import java.time.Instant
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.UseSerializers

@Serializable
data class Points(
    @SerialName("puntosActuales") val current: Int = 0,
    /** Lo que valen al pagar, según el servidor */
    @SerialName("valorDolares") val worth: Double = 0.0,
)

@Serializable
enum class PointsKind(val adds: Boolean) {
    @SerialName("ganancia") EARNED(true),
    @SerialName("uso") USED(false),

    /** Vuelven los que se habían usado */
    @SerialName("devolucion") RETURNED(true),

    /** Se retiran los que se habían ganado */
    @SerialName("reverso") REVOKED(false),
}

@Serializable
data class PointsMove(
    val id: Int,
    @SerialName("tipo") val kind: PointsKind,
    @SerialName("puntos") val points: Int,
    @SerialName("concepto") val concept: String,
    @SerialName("fecha") val date: Instant,
    @SerialName("puntosNuevos") val balance: Int? = null,
)

@Serializable
data class LevelTier(val id: String, @SerialName("nombre") val name: String, @SerialName("desde") val from: Int, @SerialName("regalo") val gift: Int)

@Serializable
data class NextLevel(@SerialName("nivel") val id: String, @SerialName("faltan") val missing: Int)

@Serializable
data class Level(
    /** `null` hasta la primera visita */
    @SerialName("nivel") val current: String? = null,
    @SerialName("visitas") val visits: Int = 0,
    @SerialName("siguiente") val next: NextLevel? = null,
    /** Los puntos de cumpleaños de este año, si ya llegaron */
    @SerialName("regalo") val gift: Int? = null,
    @SerialName("niveles") val levels: List<LevelTier> = emptyList(),
) {
    fun name(id: String?): String? = levels.find { it.id == id }?.name
}

@Serializable
data class Reward(
    val id: Int,
    @SerialName("nombre") val name: String,
    @SerialName("descripcion") val description: String? = null,
    @SerialName("puntosRequeridos") val points: Int,
    @SerialName("imagenUrl") val image: String? = null,
    @SerialName("stock") val stock: Int? = null,
    @SerialName("validezDias") val validDays: Int? = null,
) {
    val soldOut: Boolean get() = stock != null && stock <= 0
}

@Serializable
data class RewardInfo(val id: Int? = null, @SerialName("nombre") val name: String, @SerialName("imagenUrl") val image: String? = null)

/** Lo que se cambió por puntos: el código se enseña en el cine */
@Serializable
data class Redemption(
    @SerialName("codigo") val code: String,
    @SerialName("recompensa") val reward: RewardInfo,
    @SerialName("fechaCanje") val redeemedAt: Instant,
    @SerialName("fechaVencimiento") val expiresAt: Instant,
    @SerialName("usado") val used: Boolean = false,
    @SerialName("fechaUso") val usedAt: Instant? = null,
) {
    fun active(now: Instant): Boolean = !used && now < expiresAt
}

/** Lo que hay que entregar. `null` si esa recompensa ya no está en el catálogo */
@Serializable
data class Delivery(@SerialName("recompensa") val reward: String? = null)

@Serializable
data class Redeemed(
    @SerialName("codigoCanje") val code: String,
    @SerialName("puntosUsados") val points: Int,
    @SerialName("fechaExpiracion") val expiresAt: Instant,
)
