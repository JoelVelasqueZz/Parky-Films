package com.parkyfilms.core.data.account

import com.parkyfilms.core.data.info.InfoRepository
import com.parkyfilms.core.data.network.ParkyApi
import com.parkyfilms.core.model.Account
import com.parkyfilms.core.model.TermsAcceptance
import javax.inject.Inject
import javax.inject.Singleton

/** Los datos de la cuenta que no hacen falta para entrar */
@Singleton
class AccountRepository @Inject constructor(private val api: ParkyApi, private val info: InfoRepository) {
    suspend fun account(): Account = api.account()

    /** Se acepta la versión vigente, no la que la persona vio alguna vez */
    suspend fun acceptTerms() = api.acceptTerms(TermsAcceptance(info.legal().version, acceptsTerms = true, over15 = true))
}
