package com.parkyfilms.core.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class Promotion(
    @SerialName("clave") val key: String,
    /** «entradas» o «bar»: sobre qué descuenta */
    @SerialName("tipo") val kind: String,
    @SerialName("nombre") val name: String,
    /** Lo que se ahorra, en dos o tres palabras */
    @SerialName("resumen") val summary: String,
    @SerialName("descripcion") val description: String,
    /** 1 lunes … 7 domingo; nulo si vale cualquier día */
    @SerialName("dias") val days: List<Int>? = null,
    @SerialName("hoy") val today: Boolean = false,
) {
    val forSnacks: Boolean get() = kind == "bar"
}

/** La que le toca a una función */
@Serializable
data class ShowtimePromotion(
    @SerialName("nombre") val name: String,
    @SerialName("resumen") val summary: String,
)

/** Lo que ahorró una promoción. Los precios de la compra ya lo tienen descontado */
@Serializable
data class Saving(
    @SerialName("nombre") val name: String,
    @SerialName("ahorro") val amount: Double,
)
