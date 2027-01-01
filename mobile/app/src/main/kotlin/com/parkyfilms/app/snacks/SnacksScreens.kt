package com.parkyfilms.app.snacks

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.common.PromotionRow
import com.parkyfilms.app.booking.PurchasePage
import com.parkyfilms.app.booking.TimeAnnouncer
import com.parkyfilms.app.booking.placeAndTime
import com.parkyfilms.app.booking.timeLeft
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.ProductImage
import com.parkyfilms.app.common.text
import com.parkyfilms.core.data.booking.CartStore
import com.parkyfilms.core.designsystem.component.Notice
import com.parkyfilms.core.designsystem.component.NoticeKind
import com.parkyfilms.core.designsystem.component.ParkyButton
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.component.PurchaseStub
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.designsystem.theme.ParkyTheme
import com.parkyfilms.core.designsystem.theme.dataStyle
import com.parkyfilms.core.model.CartLine
import com.parkyfilms.core.model.Product
import com.parkyfilms.core.model.money

/** La pestaña: se puede pedir para el bar sin comprar entradas */
@Composable
fun SnacksScreen(padding: PaddingValues, onContinue: () -> Unit, model: SnacksViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val seconds by model.secondsLeft.collectAsStateWithLifecycle()
    Column(Modifier.fillMaxSize().padding(bottom = padding.calculateBottomPadding())) {
        SnackList(state, model, Modifier.weight(1f).statusBarsPadding()) {
            item(key = "titulo") {
                Column(Modifier.padding(start = ParkyTheme.margin, end = ParkyTheme.margin, top = 20.dp), Arrangement.spacedBy(6.dp)) {
                    Text(stringResource(R.string.snacks_title), Modifier.semantics { heading() }, ParkyTheme.colors.title, style = MaterialTheme.typography.headlineMedium)
                    Text(stringResource(R.string.snacks_help), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
        if (state.count > 0) Box(Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) { Stub(state, seconds, R.string.go_on, onContinue) }
    }
}

/** El paso entre los asientos y el pago. Se puede seguir sin elegir nada */
@Composable
fun SnackStepScreen(onBack: () -> Unit, onContinue: () -> Unit, model: SnacksViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val seconds by model.secondsLeft.collectAsStateWithLifecycle()
    PurchasePage(stringResource(R.string.snack_step_title), state.hold?.showtime?.poster, onBack, stub = {
        Stub(state, seconds, if (state.count == 0) R.string.skip_snacks else R.string.go_on, onContinue)
    }) {
        TimeAnnouncer(seconds)
        SnackList(state, model, Modifier.weight(1f)) {}
    }
}

@Composable
private fun Stub(state: SnacksState, seconds: Int, action: Int, onClick: () -> Unit) {
    val snacks = if (state.count > 0) pluralStringResource(R.plurals.snacks, state.count, state.count) else null
    val seats = state.hold?.seats?.joinToString(", ") { it.name }
    val amount = money(state.subtotal)
    val printed = seats ?: snacks.orEmpty()
    val detail = when {
        seats == null -> stringResource(R.string.pick_up_at_bar)
        snacks == null -> state.hold.showtime.placeAndTime()
        else -> stringResource(R.string.seats_and_snacks, snacks)
    }
    PurchaseStub(printed, detail, stringResource(action), amount, stringResource(R.string.go_on_description, stringResource(action), listOfNotNull(seats, snacks).joinToString(", "), amount), onClick, time = timeLeft(seconds))
}

@Composable
private fun SnackList(state: SnacksState, model: SnacksViewModel, modifier: Modifier, header: LazyListScope.() -> Unit) {
    var choosing by rememberSaveable { mutableStateOf<Int?>(null) }
    LazyColumn(modifier.fillMaxWidth(), contentPadding = PaddingValues(bottom = 20.dp)) {
        header()
        if (state.categories.isEmpty()) item {
            val failure = state.failure
            if (failure != null) FailureState(failure, model::refresh)
            else Column(Modifier.padding(ParkyTheme.margin).loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(12.dp)) {
                repeat(6) { Skeleton(Modifier.fillMaxWidth().height(76.dp)) }
            }
        } else state.failure?.let { item { Notice(it.text(), Modifier.padding(ParkyTheme.margin), NoticeKind.Offline) } }
        // Siempre está y nunca mide cero: si entrara después, quedaría por encima de lo que ya se ve
        item(key = "promociones") {
            Box(Modifier.heightIn(min = 1.dp)) { if (state.categories.isNotEmpty()) PromotionRow(state.promotions, Modifier.padding(top = 20.dp)) }
        }
        for ((category, products) in state.categories) {
            item(key = category) { SectionTitle(category, Modifier.padding(start = ParkyTheme.margin, end = ParkyTheme.margin, top = 24.dp, bottom = 4.dp)) }
            items(products, key = { it.id }) { product ->
                ProductRow(product, state, model) { choosing = product.id }
            }
        }
    }
    state.categories.flatMap { it.second }.find { it.id == choosing }?.let { product ->
        OptionsSheet(product, { choosing = null }) { choosing = null; model.add(it) }
    }
}

@Composable
private fun ProductRow(product: Product, state: SnacksState, model: SnacksViewModel, onOptions: () -> Unit) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    val lines = state.linesOf(product)
    Column(Modifier.fillMaxWidth().padding(horizontal = ParkyTheme.margin)) {
        Row(Modifier.fillMaxWidth().padding(vertical = 10.dp).alpha(if (product.soldOut) 0.65f else 1f), Arrangement.spacedBy(14.dp), Alignment.CenterVertically) {
            ProductImage(product.image, 72.dp)
            Column(Modifier.weight(1f), Arrangement.spacedBy(2.dp)) {
                Text(product.name, color = ParkyTheme.colors.title, style = MaterialTheme.typography.titleMedium)
                val content = product.comboItems.joinToString(", ") { it.name }.ifEmpty { product.description }
                if (!content.isNullOrBlank()) Text(content, color = muted, style = MaterialTheme.typography.bodySmall)
                Text(
                    when {
                        product.soldOut -> stringResource(R.string.sold_out)
                        product.sizes.isNotEmpty() -> stringResource(R.string.from_price, money(product.sizes.minOf { it.price }))
                        else -> money(product.finalPrice)
                    },
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            if (!product.hasOptions) lines.firstOrNull()?.let { Stepper(product.name, it.quantity, canAdd = !product.soldOut) { quantity -> model.setQuantity(it, quantity) } }
            if (!product.soldOut && (product.hasOptions || lines.isEmpty())) {
                RoundButton(ParkyIcon.Plus, stringResource(R.string.add_product, product.name)) { if (product.hasOptions) onOptions() else model.add(CartLine(product.id, 1)) }
            }
        }
        // Con opciones, cada combinación elegida tiene su propia cantidad
        if (product.hasOptions) for (line in lines) Row(Modifier.fillMaxWidth().padding(start = 86.dp, bottom = 8.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
            val options = product.optionsOf(line)
            Text(options, Modifier.weight(1f), muted, style = MaterialTheme.typography.bodySmall)
            Stepper("${product.name}, $options", line.quantity, canAdd = !product.soldOut) { model.setQuantity(line, it) }
        }
        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
    }
}

private fun Product.optionsOf(line: CartLine): String =
    (sizes.filter { it.id == line.sizeId } + extras.filter { it.id in line.extraIds }).joinToString(", ") { it.name }

@Composable
fun Stepper(name: String, quantity: Int, canAdd: Boolean, onChange: (Int) -> Unit) {
    val label = pluralStringResource(R.plurals.quantity_of, quantity, quantity, name)
    Row(verticalAlignment = Alignment.CenterVertically) {
        RoundButton(if (quantity == 1) ParkyIcon.Trash else ParkyIcon.Minus, stringResource(if (quantity == 1) R.string.remove_product else R.string.one_less, name)) { onChange(quantity - 1) }
        Text("$quantity", Modifier.widthIn(min = 32.dp).semantics { contentDescription = label; liveRegion = LiveRegionMode.Polite }, textAlign = TextAlign.Center, style = dataStyle(20.sp))
        RoundButton(ParkyIcon.Plus, stringResource(R.string.one_more, name), canAdd && quantity < CartStore.MAX_PER_LINE) { onChange(quantity + 1) }
    }
}

@Composable
private fun RoundButton(icon: ParkyIcon, label: String, enabled: Boolean = true, onClick: () -> Unit) = FilledTonalIconButton(
    onClick, enabled = enabled,
    colors = IconButtonDefaults.filledTonalIconButtonColors(ParkyTheme.colors.stub, ParkyTheme.colors.onStub),
) { ParkyIcon(icon, Modifier.size(20.dp), label) }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun OptionsSheet(product: Product, onDismiss: () -> Unit, onAdd: (CartLine) -> Unit) {
    var size by remember(product.id) { mutableStateOf(product.sizes.firstOrNull()?.id) }
    var extras by remember(product.id) { mutableStateOf(emptySet<Int>()) }
    val line = CartLine(product.id, 1, size, extras.sorted())
    ModalBottomSheet(onDismiss, containerColor = MaterialTheme.colorScheme.background) {
        Column(Modifier.verticalScroll(rememberScrollState()).navigationBarsPadding().padding(horizontal = ParkyTheme.margin).padding(bottom = 16.dp)) {
            SectionTitle(product.name)
            for (option in product.sizes) Option(option.name, money(option.price), Modifier.selectable(option.id == size, role = Role.RadioButton) { size = option.id }) { RadioButton(option.id == size, null) }
            if (product.extras.isNotEmpty()) Text(stringResource(R.string.extras), Modifier.padding(top = 12.dp).semantics { heading() }, style = MaterialTheme.typography.titleMedium)
            for (option in product.extras) {
                val id = option.id ?: continue
                Option(option.name, stringResource(R.string.plus_price, money(option.price)), Modifier.toggleable(id in extras, role = Role.Checkbox) { extras = if (it) extras + id else extras - id }) { Checkbox(id in extras, null) }
            }
            ParkyButton(stringResource(R.string.add_for, money(product.priceOf(line))), { onAdd(line) }, Modifier.fillMaxWidth().padding(top = 16.dp))
        }
    }
}

@Composable
private fun Option(name: String, price: String, modifier: Modifier, control: @Composable () -> Unit) {
    Row(modifier.fillMaxWidth().heightIn(min = 52.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        control()
        Text(name, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
        Text(price, style = MaterialTheme.typography.bodyLarge)
    }
}
