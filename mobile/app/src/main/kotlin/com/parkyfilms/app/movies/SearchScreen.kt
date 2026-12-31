package com.parkyfilms.app.movies

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.FilterChip
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.parkyfilms.app.R
import com.parkyfilms.app.common.value
import com.parkyfilms.core.designsystem.component.MessageState
import com.parkyfilms.core.designsystem.component.ParkyField
import com.parkyfilms.core.designsystem.component.ParkyIcon
import com.parkyfilms.core.designsystem.theme.ParkyTheme

@Composable
fun SearchScreen(links: MovieLinks, onBack: () -> Unit, model: BillboardViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { if (state.query.isEmpty() && state.genre == null) focus.requestFocus() }
    val content = state.content.value

    Column(Modifier.statusBarsPadding().imePadding()) {
        Row(Modifier.fillMaxWidth().padding(start = 6.dp, end = ParkyTheme.margin, top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onBack) { ParkyIcon(ParkyIcon.Back, label = stringResource(R.string.back)) }
            ParkyField(
                state.query, model::search, stringResource(R.string.search_hint), Modifier.weight(1f).focusRequester(focus), imeAction = ImeAction.Search,
                trailing = if (state.query.isEmpty()) null else {
                    { IconButton({ model.search("") }) { ParkyIcon(ParkyIcon.Close, label = stringResource(R.string.clear_search)) } }
                },
            )
        }
        LazyColumn(contentPadding = PaddingValues(bottom = 32.dp)) {
            item {
                FlowRow(Modifier.padding(horizontal = ParkyTheme.margin, vertical = 8.dp), Arrangement.spacedBy(8.dp)) {
                    for (genre in content?.genres.orEmpty()) FilterChip(genre == state.genre, { model.toggleGenre(genre) }, { Text(genre) })
                }
            }
            if (content != null) {
                if (state.results.isEmpty()) item { MessageState(ParkyIcon.Search, stringResource(R.string.no_results), stringResource(R.string.no_results_help)) }
                entries(state.results, content.catalog, content.today, links)
            }
        }
    }
}
