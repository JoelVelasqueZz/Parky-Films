package com.parkyfilms.app.scan

import androidx.lifecycle.viewModelScope
import com.parkyfilms.app.R
import com.parkyfilms.app.common.FormViewModel
import com.parkyfilms.app.common.UiText
import com.parkyfilms.app.common.text
import com.parkyfilms.app.common.value
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Un código que se lee con la cámara o se escribe. Mientras se lee o se envía uno, los demás se ignoran */
abstract class ScanViewModel : FormViewModel(mapOf(CODE to "")) {
    private var reading: Job? = null

    fun scan(scanner: CodeScanner) {
        if (reading?.isActive == true || mutable.value.busy) return
        reading = viewModelScope.launch {
            when (val scan = scanner.scan()) {
                is Scan.Read -> read(scan.text)
                Scan.Unavailable -> say(R.string.scanner_unavailable)
                Scan.Cancelled -> Unit
            }
        }
    }

    protected abstract fun read(text: String)

    protected fun say(text: Int) = mutable.update { it.copy(failure = UiText.Res(text)) }

    companion object {
        const val CODE = "codigo"
    }
}
