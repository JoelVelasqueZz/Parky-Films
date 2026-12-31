package com.parkyfilms.core.designsystem

import com.parkyfilms.core.designsystem.theme.BRAND_HUE
import com.parkyfilms.core.designsystem.theme.Tint
import com.parkyfilms.core.designsystem.theme.dominantTint
import com.parkyfilms.core.designsystem.theme.oklch
import kotlin.math.pow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RoomColorsTest {
    private fun luminance(argb: Int): Double {
        fun channel(shift: Int): Double {
            val v = ((argb shr shift) and 0xFF) / 255.0
            return if (v <= 0.04045) v / 12.92 else ((v + 0.055) / 1.055).pow(2.4)
        }
        return 0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0)
    }

    private fun contrast(a: Int, b: Int): Double {
        val (light, dark) = listOf(luminance(a), luminance(b)).sortedDescending()
        return (light + 0.05) / (dark + 0.05)
    }

    @Test fun `el texto de la sala se lee con cualquier póster`() {
        for (hue in 0 until 360 step 5) for (chroma in listOf(Tint.MIN_CHROMA, Tint.MAX_CHROMA)) {
            val tint = Tint(hue.toDouble(), chroma)
            for (surface in listOf(tint.background, tint.surface)) {
                assertTrue("texto, matiz $hue", contrast(tint.onRoom, surface) >= 7.0)
                assertTrue("secundario, matiz $hue", contrast(tint.secondary, surface) >= 4.5)
                assertTrue("amarillo, matiz $hue", contrast(0xFFFFD23F.toInt(), surface) >= 4.5)
            }
        }
    }

    @Test fun `oklch da los colores conocidos`() {
        assertEquals(0xFFFFFFFF.toInt(), oklch(1.0, 0.0, 0.0))
        assertEquals(0xFF000000.toInt(), oklch(0.0, 0.0, 0.0))
        val red = oklch(0.628, 0.2577, 29.23)
        assertTrue((red shr 16 and 0xFF) > 250 && (red shr 8 and 0xFF) < 8 && (red and 0xFF) < 8)
    }

    @Test fun `gana el color con más presencia, no el que ocupa más`() {
        val pixels = IntArray(100) { if (it < 70) 0xFF777777.toInt() else 0xFF1040C0.toInt() }
        assertEquals(264.0, dominantTint(pixels).hue, 12.0)
    }

    @Test fun `el amarillo y el oliva pasan al verde de la marca`() {
        assertEquals(BRAND_HUE, dominantTint(IntArray(50) { 0xFFC8B400.toInt() }).hue, 0.0)
    }

    @Test fun `un póster gris o vacío usa el verde de la marca`() {
        assertEquals(BRAND_HUE, dominantTint(IntArray(50) { 0xFF808080.toInt() }).hue, 0.0)
        assertEquals(BRAND_HUE, dominantTint(IntArray(0)).hue, 0.0)
    }
}
