package com.parkyfilms.app.points

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.parkyfilms.app.R
import com.parkyfilms.app.common.ProductImage
import com.parkyfilms.core.designsystem.component.TicketShape
import com.parkyfilms.core.designsystem.component.perforation
import com.parkyfilms.core.designsystem.theme.Brand
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.Reward

/** Con cuántas quedan se avisa, como en la web */
private const val FEW = 10

/** Un vale: el talón se imprime de amarillo según los puntos que se tienen. Lleno, ya se puede canjear */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun RewardVoucher(reward: Reward, state: PointsState, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val scheme = MaterialTheme.colorScheme
    val balance = state.balance
    val missing = state.missing(reward)
    val filled = if (balance == null || reward.soldOut) 0f else (balance.toFloat() / reward.points).coerceIn(0f, 1f)
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    var cut by remember { mutableFloatStateOf(0f) }
    Column(modifier.fillMaxWidth().clip(TicketShape(18.dp, 9.dp) { cut }).background(scheme.surfaceContainer).clickable(role = Role.Button, onClick = onClick)) {
        Row(Modifier.fillMaxWidth().padding(16.dp).alpha(if (reward.soldOut) 0.65f else 1f), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
            ProductImage(reward.image, 96.dp)
            Column(Modifier.weight(1f), Arrangement.spacedBy(3.dp)) {
                Text(reward.name, color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleLarge)
                reward.description?.let { Text(it, color = scheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
                val left = reward.stock
                if (left != null && left in 1..FEW) Text(pluralStringResource(R.plurals.rewards_left, left, left), style = MaterialTheme.typography.labelMedium)
            }
        }
        // Como la entrada, el talón no cambia de noche: el texto oscuro se lee sobre lo impreso y lo que falta
        Box(
            Modifier.fillMaxWidth().onPlaced { cut = it.positionInParent().y }.background(Brand.Paper)
                .drawBehind { drawRect(Brand.Yellow, Offset(if (rtl) size.width * (1 - filled) else 0f, 0f), Size(size.width * filled, size.height)) }
                .perforation(Brand.Ink.copy(alpha = 0.55f), vertical = false, inset = 16.dp),
        ) {
            FlowRow(Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = 16.dp, vertical = 10.dp), Arrangement.SpaceBetween, Arrangement.Center) {
                Text(stringResource(R.string.points_count, reward.points), Modifier.align(Alignment.CenterVertically), Brand.Ink, style = dataStyle(24.sp))
                val status = when {
                    reward.soldOut -> stringResource(R.string.sold_out)
                    balance == null -> null
                    missing > 0 -> pluralStringResource(R.plurals.points_missing, missing, missing)
                    else -> stringResource(R.string.redeem)
                }
                status?.let { Text(it, Modifier.align(Alignment.CenterVertically), Brand.Ink, style = MaterialTheme.typography.labelLarge) }
            }
        }
    }
}
