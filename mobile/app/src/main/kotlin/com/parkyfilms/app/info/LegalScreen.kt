package com.parkyfilms.app.info

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.auth.FormPage
import com.parkyfilms.app.common.FailureState
import com.parkyfilms.app.common.Load
import com.parkyfilms.app.common.load
import com.parkyfilms.core.data.info.InfoRepository
import com.parkyfilms.core.designsystem.component.SectionTitle
import com.parkyfilms.core.designsystem.component.Skeleton
import com.parkyfilms.core.designsystem.component.loadingRegion
import com.parkyfilms.core.model.Legal
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

@HiltViewModel
class LegalViewModel @Inject constructor(private val info: InfoRepository) : ViewModel() {
    private val mutable = MutableStateFlow<Load<Legal>>(Load.Loading)
    val state = mutable.asStateFlow()

    init { refresh() }

    fun refresh() {
        mutable.value = Load.Loading
        viewModelScope.launch { mutable.value = load { info.legal() } }
    }
}

@Composable
fun LegalScreen(privacy: Boolean, onBack: () -> Unit, model: LegalViewModel = hiltViewModel()) {
    val state by model.state.collectAsStateWithLifecycle()
    FormPage(stringResource(if (privacy) R.string.privacy_policy else R.string.terms), onBack) {
        when (val legal = state) {
            Load.Loading -> Column(Modifier.loadingRegion(stringResource(R.string.loading)), Arrangement.spacedBy(16.dp)) {
                repeat(6) { Skeleton(Modifier.fillMaxWidth().height(72.dp)) }
            }
            is Load.Failed -> FailureState(legal.failure, model::refresh)
            is Load.Ready -> for (section in (if (privacy) legal.value.privacy else legal.value.terms).sections) {
                SectionTitle(section.title, Modifier.padding(top = 12.dp))
                for (paragraph in section.paragraphs) Text(paragraph, style = MaterialTheme.typography.bodyLarge)
            }
        }
    }
}
