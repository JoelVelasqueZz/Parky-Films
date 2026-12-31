package com.parkyfilms.app

import androidx.lifecycle.ViewModel
import com.parkyfilms.core.data.session.SessionStore
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject

/** Lo que afecta a toda la app, esté en la pantalla que esté */
@HiltViewModel
class AppViewModel @Inject constructor(store: SessionStore) : ViewModel() {
    val session = store.state
}
