package com.parkyfilms.core.designsystem.theme

import kotlin.math.atan2
import kotlin.math.cbrt
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin

const val BRAND_HUE = 158.0

/**
 * El color de la sala, sacado del póster. Solo aporta matiz y viveza: la luminosidad es fija,
 * así el texto se lee igual de bien con cualquier película.
 */
data class Tint(val hue: Double, private val rawChroma: Double) {
    private val chroma = rawChroma.coerceIn(MIN_CHROMA, MAX_CHROMA)

    val background: Int get() = oklch(0.235, chroma, hue)
    val surface: Int get() = oklch(0.32, chroma, hue)
    val outline: Int get() = oklch(0.55, chroma, hue)
    val onRoom: Int get() = oklch(1.0, 0.0, 0.0)
    val secondary: Int get() = oklch(0.86, 0.02, hue)

    companion object {
        const val MIN_CHROMA = 0.04
        const val MAX_CHROMA = 0.075
        val Brand = Tint(BRAND_HUE, 0.05)
    }
}

private const val GROUPS = 24
private const val DEGREES = 360 / GROUPS

/** El matiz con más presencia entre [pixels] (ARGB), medido en OKLab */
fun dominantTint(pixels: IntArray): Tint {
    val weight = DoubleArray(GROUPS)
    val sumA = DoubleArray(GROUPS)
    val sumB = DoubleArray(GROUPS)
    var counted = 0
    for (pixel in pixels) {
        val (l, a, b) = toOklab(pixel)
        if (l < 0.15 || l > 0.95) continue
        counted++
        val hue = degrees(a, b)
        val chroma = hypot(a, b)
        // La piel sale en casi todos los pósters: pesa menos para no acabar siempre en marrón
        val presence = if (hue > 35 && hue < 85 && chroma < 0.14) chroma * 0.4 else chroma
        val group = (hue / DEGREES).toInt() % GROUPS
        weight[group] += presence
        sumA[group] += a * presence
        sumB[group] += b * presence
    }
    fun score(i: Int) = weight[i] + 0.5 * (weight[(i + 1) % GROUPS] + weight[(i + GROUPS - 1) % GROUPS])
    val best = weight.indices.maxBy(::score)
    val presence = if (counted == 0) 0.0 else score(best) / counted
    if (presence < 0.01) return Tint.Brand

    val hue = degrees(sumA[best], sumB[best])
    // Oscurecidos, los amarillos y los oliva se ven sucios
    return if (hue in 68.0..140.0) Tint.Brand else Tint(hue, presence * 1.6)
}

private fun degrees(a: Double, b: Double) = (Math.toDegrees(atan2(b, a)) + 360) % 360

fun oklch(lightness: Double, chroma: Double, hue: Double): Int {
    val a = chroma * cos(Math.toRadians(hue))
    val b = chroma * sin(Math.toRadians(hue))
    val l = (lightness + 0.3963377774 * a + 0.2158037573 * b).pow(3)
    val m = (lightness - 0.1055613458 * a - 0.0638541728 * b).pow(3)
    val s = (lightness - 0.0894841775 * a - 1.2914855480 * b).pow(3)
    fun channel(linear: Double): Int {
        val v = linear.coerceIn(0.0, 1.0)
        return ((if (v <= 0.0031308) 12.92 * v else 1.055 * v.pow(1 / 2.4) - 0.055) * 255).roundToInt()
    }
    val red = channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)
    val green = channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)
    val blue = channel(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s)
    return (0xFF shl 24) or (red shl 16) or (green shl 8) or blue
}

private fun toOklab(argb: Int): Triple<Double, Double, Double> {
    fun linear(shift: Int): Double {
        val v = ((argb shr shift) and 0xFF) / 255.0
        return if (v <= 0.04045) v / 12.92 else ((v + 0.055) / 1.055).pow(2.4)
    }
    val r = linear(16)
    val g = linear(8)
    val b = linear(0)
    val l = cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    val m = cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    val s = cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return Triple(
        0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
        1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
        0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    )
}
