package com.parkyfilms.core.model

import org.junit.Assert.assertEquals
import org.junit.Test

class SnacksTest {
    private val popcorn = Product(
        1, "Palomitas", price = 4.5, category = "Palomitas",
        sizes = listOf(ProductOption(1, "Mediana", 4.5), ProductOption(2, "Grande", 6.0)),
        extras = listOf(ProductOption(7, "Mantequilla", 0.75), ProductOption(8, "Queso", 1.0)),
    )

    @Test fun `el tamaño tiene su propio precio y los extras se suman`() {
        assertEquals(15.5, popcorn.priceOf(CartLine(1, 2, sizeId = 2, extraIds = listOf(7, 8))), 0.001)
        assertEquals(4.5, popcorn.priceOf(CartLine(1, 1, sizeId = 1)), 0.001)
    }

    @Test fun `solo los combos llevan descuento`() {
        val combo = Product(2, "Combo", price = 8.5, category = "Combos", combo = true, discount = 1.5)
        assertEquals(14.0, combo.priceOf(CartLine(2, 2)), 0.001)
        assertEquals(8.5, combo.copy(combo = false).priceOf(CartLine(2, 1)), 0.001)
    }
}
