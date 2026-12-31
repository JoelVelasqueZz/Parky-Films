package com.parkyfilms.app.common

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.parkyfilms.app.R
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.TearShape
import com.parkyfilms.core.designsystem.component.perforation
import com.parkyfilms.core.designsystem.theme.Brand
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.Promotion
import com.parkyfilms.core.model.Saving
import com.parkyfilms.core.model.money
import java.time.DayOfWeek
import java.time.format.TextStyle
import java.util.Locale

/** Cupones en fila. El talón dice lo que se ahorra y va de amarillo si vale hoy */
@Composable
fun PromotionRow(promotions: List<Promotion>, modifier: Modifier = Modifier) {
    if (promotions.isEmpty()) return
    // Con letra grande el cupón crece, hasta casi el ancho del teléfono
    val scale = LocalDensity.current.fontScale.coerceIn(1f, 1.2f)
    Column(modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp)) {
        SectionTitle(stringResource(R.string.promotions), Modifier.padding(horizontal = ParkyTheme.margin))
        Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = ParkyTheme.margin).height(IntrinsicSize.Max), Arrangement.spacedBy(12.dp)) {
            for (promotion in promotions.sortedByDescending { it.today }) Coupon(promotion, Modifier.width(284.dp * scale).fillMaxHeight())
        }
    }
}

@Composable
private fun Coupon(promotion: Promotion, modifier: Modifier) {
    val scheme = MaterialTheme.colorScheme
    val tear = 104.dp * LocalDensity.current.fontScale.coerceIn(1f, 1.2f)
    Row(modifier.clip(TearShape(16.dp, 8.dp, tear)).background(scheme.surfaceContainer).semantics(mergeDescendants = true) {}) {
        Column(Modifier.weight(1f).padding(start = 16.dp, end = 12.dp, top = 14.dp, bottom = 14.dp), Arrangement.spacedBy(3.dp)) {
            Text(promotion.name, color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleMedium)
            Text(promotion.description, color = scheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            Text(promotion.whenItApplies(), style = MaterialTheme.typography.labelMedium)
        }
        // Como en la entrada, el talón no cambia de noche
        Box(
            Modifier.width(tear).fillMaxHeight().background(if (promotion.today) Brand.Yellow else Brand.Paper)
                .perforation(Brand.Ink.copy(alpha = 0.55f), vertical = true, inset = 14.dp).padding(horizontal = 12.dp, vertical = 10.dp),
            Alignment.CenterStart,
        ) { Text(promotion.summary, color = Brand.Ink, style = dataStyle(20.sp)) }
    }
}

@Composable
private fun Promotion.whenItApplies(): String {
    val days = days
    return when {
        today -> stringResource(R.string.promotion_today)
        days.isNullOrEmpty() -> stringResource(R.string.promotion_any_day)
        days.size > 2 -> stringResource(R.string.promotion_day_range, dayOfWeek(days.first()), dayOfWeek(days.last()))
        // «los martes», «los domingos»
        else -> stringResource(R.string.promotion_days, days.joinToString(" y ") { day -> dayOfWeek(day).let { if (it.endsWith("o")) it + "s" else it } })
    }
}

private fun dayOfWeek(day: Int): String = DayOfWeek.of(day).getDisplayName(TextStyle.FULL, Locale.forLanguageTag("es-EC"))

/** Lo que ahorraron las promociones de una compra */
@Composable
fun Savings(savings: List<Saving>) {
    for (saving in savings) Row(
        Modifier.fillMaxWidth().clip(MaterialTheme.shapes.extraSmall).background(Brand.Yellow).semantics(mergeDescendants = true) {}.padding(horizontal = 12.dp, vertical = 8.dp),
        Arrangement.spacedBy(12.dp),
    ) {
        Text(saving.name, Modifier.weight(1f), Brand.Ink, style = MaterialTheme.typography.bodyMedium)
        Text(stringResource(R.string.you_save, money(saving.amount)), color = Brand.Ink, style = MaterialTheme.typography.titleSmall)
    }
}
