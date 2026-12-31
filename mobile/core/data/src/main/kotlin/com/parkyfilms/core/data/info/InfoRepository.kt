package com.parkyfilms.core.data.info

import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.data.storage.DocumentDao
import com.parkyfilms.core.data.storage.read
import com.parkyfilms.core.data.storage.write
import com.parkyfilms.core.model.Legal
import com.parkyfilms.core.model.SupportRequest
import java.io.IOException
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class InfoRepository @Inject constructor(private val api: ParkyApi, private val documents: DocumentDao) {
    /** Los textos vigentes. Sin conexión, los últimos que se leyeron */
    suspend fun legal(): Legal = try {
        api.legal().also { documents.write(LEGAL, it) }
    } catch (e: IOException) {
        documents.read<Legal>(LEGAL) ?: throw e
    }

    suspend fun contact(request: SupportRequest) = api.support(request)

    private companion object {
        const val LEGAL = "legal"
    }
}
