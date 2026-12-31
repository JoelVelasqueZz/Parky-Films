package com.parkyfilms.app.profile

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.auth.FormFailure
import com.parkyfilms.app.auth.FormPage
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.load
import com.parkyfilms.app.common.toUiText
import com.parkyfilms.app.common.value
import com.parkyfilms.core.data.catalog.CatalogRepository
import com.parkyfilms.core.data.network.Failure
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.designsystem.component.ParkyChip
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.model.FormatInfo
import com.parkyfilms.core.model.PreferencesUpdate
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

data class Choices(val genres: List<String> = emptyList(), val format: String = "", val promotions: Boolean = false, val recommendations: Boolean = false) {
    fun since(before: Choices) = PreferencesUpdate(
        genres.takeIf { it != before.genres }, format.takeIf { it != before.format },
        promotions.takeIf { it != before.promotions }, recommendations.takeIf { it != before.recommendations },
    )
}

data class PreferencesState(
    val genres: List<String> = emptyList(),
    val formats: List<FormatInfo> = emptyList(),
    val chosen: Choices = Choices(),
    val loaded: Load<Unit> = Load.Loading,
    val failure: Failure? = null,
)

/** Gustos y permisos. Cada toque se guarda; si no se puede, vuelve a verse lo último guardado */
@HiltViewModel
class PreferencesViewModel @Inject constructor(private val api: ParkyApi, private val catalog: CatalogRepository) : ViewModel() {
    private val mutable = MutableStateFlow(PreferencesState())
    val state = mutable.asStateFlow()

    /** Lo que tiene el servidor */
    private var saved = mutable.value.chosen
    private var saving: Job? = null

    /** Cuántos cambios van: una respuesta pedida antes del último ya no vale */
    private var changes = 0

    fun refresh() {
        if (saving?.isActive == true) return
        viewModelScope.launch {
            val seen = changes
            mutable.update { if (it.loaded is Load.Ready) it else it.copy(loaded = Load.Loading) }
            val formats = async { load { api.catalogInfo().formats }.value.orEmpty() }
            if (catalog.catalog.first() == null) load { catalog.refresh() }
            val showing = catalog.catalog.first()?.movies.orEmpty().mapNotNull { it.genre }
            when (val account = load { api.account() }) {
                is Load.Ready -> if (seen == changes) {
                    val (tastes, permissions) = account.value.tastes to account.value.permissions
                    saved = Choices(tastes.genres, tastes.format.orEmpty(), permissions.promotions, permissions.recommendations)
                    // Uno elegido que hoy no está en cartelera sigue a la vista: si no, no se podría quitar
                    mutable.value = PreferencesState((showing + tastes.genres).distinct().sorted(), formats.await(), saved, Load.Ready(Unit))
                }
                is Load.Failed -> mutable.update { if (it.loaded is Load.Ready) it else it.copy(loaded = account) }
                Load.Loading -> Unit
            }
        }
    }

    fun toggle(genre: String) = change { it.copy(genres = if (genre in it.genres) it.genres - genre else it.genres + genre) }
    fun prefer(format: String) = change { it.copy(format = format) }
    fun recommendations(allowed: Boolean) = change { it.copy(recommendations = allowed) }
    fun promotions(allowed: Boolean) = change { it.copy(promotions = allowed) }

    private fun change(edit: (Choices) -> Choices) {
        changes++
        mutable.update { it.copy(chosen = edit(it.chosen), failure = null) }
        if (saving?.isActive == true) return
        // De una en una, y lo último que se tocó manda. Salir de la pantalla no lo interrumpe
        saving = viewModelScope.launch {
            withContext(NonCancellable) {
                while (saved != mutable.value.chosen) {
                    val sent = mutable.value.chosen
                    when (val result = load { api.savePreferences(sent.since(saved)) }) {
                        is Load.Failed -> mutable.update { it.copy(chosen = saved, failure = result.failure) }
                        else -> saved = sent
                    }
                }
            }
        }
    }
}

@Composable
fun PreferencesScreen(onBack: () -> Unit, model: PreferencesViewModel = hiltViewModel()) = FormPage(stringResource(R.string.preferences), onBack) {
    val state by model.state.collectAsStateWithLifecycle()
    LifecycleResumeEffect(Unit) { model.refresh(); onPauseOrDispose {} }
    when (val loaded = state.loaded) {
        Load.Loading -> Column(Modifier.loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(16.dp)) { repeat(5) { Skeleton(Modifier.fillMaxWidth().height(56.dp)) } }
        is Load.Failed -> FailureState(loaded.failure, model::refresh)
        is Load.Ready -> {
            FormFailure(state.failure?.toUiText())
            Tastes(state, model)
            SectionTitle(stringResource(R.string.permissions), Modifier.padding(top = 20.dp))
            Permission(R.string.permission_recommendations, R.string.permission_recommendations_help, state.chosen.recommendations, model::recommendations)
            Permission(R.string.permission_promotions, R.string.permission_promotions_help, state.chosen.promotions, model::promotions)
        }
    }
}

@Composable
private fun Tastes(state: PreferencesState, model: PreferencesViewModel) {
    val muted = MaterialTheme.colorScheme.onSurfaceVariant
    if (state.genres.isNotEmpty()) {
        SectionTitle(stringResource(R.string.tastes_genres))
        Text(stringResource(R.string.tastes_help), color = muted, style = MaterialTheme.typography.bodyMedium)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (genre in state.genres) ParkyChip(genre, genre in state.chosen.genres, { model.toggle(genre) })
        }
    }
    if (state.formats.isNotEmpty()) {
        SectionTitle(stringResource(R.string.tastes_format), Modifier.padding(top = 20.dp))
        FlowRow(Modifier.selectableGroup(), Arrangement.spacedBy(8.dp), Arrangement.spacedBy(8.dp)) {
            ParkyChip(stringResource(R.string.any_format), state.chosen.format.isEmpty(), { model.prefer("") })
            for (format in state.formats) ParkyChip(format.name, format.id == state.chosen.format, { model.prefer(format.id) })
        }
        state.formats.find { it.id == state.chosen.format }?.let { Text(it.explanation, color = muted, style = MaterialTheme.typography.bodyMedium) }
    }
}

@Composable
private fun Permission(@StringRes title: Int, @StringRes help: Int, allowed: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().toggleable(allowed, role = Role.Switch, onValueChange = onChange).heightIn(min = 56.dp).padding(vertical = 6.dp),
        Arrangement.spacedBy(16.dp),
        Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(stringResource(title), style = MaterialTheme.typography.titleMedium)
            Text(stringResource(help), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
        Switch(allowed, null)
    }
}
