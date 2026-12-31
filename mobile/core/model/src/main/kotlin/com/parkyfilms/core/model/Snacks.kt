package com.parkyfilms.core.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class ProductOption(
    val id: Int? = null,
    @SerialName("nombre") val name: String,
    @SerialName("precio") val price: Double,
)

@Serializable
data class ComboItem(@SerialName("itemNombre") val name: String)

@Serializable
data class Product(
    val id: Int,
    @SerialName("nombre") val name: String,
    @SerialName("descripcion") val description: String? = null,
    @SerialName("precio") val price: Double,
    @SerialName("categoria") val category: String,
    @SerialName("imagen") val image: String? = null,
    @SerialName("disponible") val available: Boolean = true,
    @SerialName("esCombo") val combo: Boolean = false,
    @SerialName("descuento") val discount: Double? = null,
    /** `null` si no se cuentan */
    @SerialName("existencias") val stock: Int? = null,
    @SerialName("tamanos") val sizes: List<ProductOption> = emptyList(),
    val extras: List<ProductOption> = emptyList(),
    val comboItems: List<ComboItem> = emptyList(),
) {
    val soldOut: Boolean get() = !available || stock == 0
    val hasOptions: Boolean get() = sizes.isNotEmpty() || extras.isNotEmpty()
    /** Solo los combos llevan descuento */
    val finalPrice: Double get() = if (combo) (price - (discount ?: 0.0)).coerceAtLeast(0.0) else price

    /** Lo que suma [line], para mostrar: lo que se cobra lo calcula el servidor */
    fun priceOf(line: CartLine): Double {
        val base = sizes.find { it.id == line.sizeId }?.price ?: finalPrice
        return (base + extras.filter { it.id in line.extraIds }.sumOf { it.price }) * line.quantity
    }
}

@Serializable
enum class BarOrderState {
    @SerialName("pagado") PAID,
    @SerialName("preparando") PREPARING,
    @SerialName("listo") READY,
    @SerialName("entregado") DELIVERED,
    @SerialName("no_retirado") NOT_COLLECTED,
    @SerialName("cancelado") CANCELLED;

    /** El paso que da el personal. `null` si ya no queda ninguno */
    val next: BarOrderState? get() = when (this) {
        PAID -> PREPARING
        PREPARING -> READY
        READY -> DELIVERED
        else -> null
    }
}

@Serializable
data class BarAdvance(@SerialName("estado") val state: BarOrderState)
