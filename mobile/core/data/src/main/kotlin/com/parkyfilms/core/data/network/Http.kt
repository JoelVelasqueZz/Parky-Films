package com.parkyfilms.core.data.network

import com.parkyfilms.core.data.session.SessionState
import com.parkyfilms.core.data.session.SessionStore
import java.lang.reflect.Type
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.serializer
import okhttp3.ConnectionPool
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.ResponseBody
import okio.BufferedSink
import retrofit2.Converter
import retrofit2.Retrofit
import retrofit2.create

val ParkyJson = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
    coerceInputValues = true
}

fun createParkyApi(origin: String, session: SessionStore): ParkyApi {
    val client = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        // El servidor cierra a los 5 segundos las conexiones quietas: se sueltan antes
        .connectionPool(ConnectionPool(5, 3, TimeUnit.SECONDS))
        .addInterceptor(SessionInterceptor(session))
        .build()
    return Retrofit.Builder().baseUrl("$origin/api/").client(client).addConverterFactory(ParkyConverter).build().create()
}

/** Añade la sesión y convierte las respuestas de error en [ApiException] */
private class SessionInterceptor(private val session: SessionStore) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val token = (runBlocking { session.current() } as? SessionState.SignedIn)?.token
        val request = chain.request().newBuilder().header("Accept", "application/json")
        token?.let { request.header("Authorization", "Bearer $it") }
        // También los que no llevan cuerpo, como canjear una recompensa
        chain.request().let { if (it.method != "GET") request.method(it.method, SentOnce(it.body ?: ByteArray(0).toRequestBody())) }

        val response = chain.proceed(request.build())
        if (response.isSuccessful) return response
        val error = response.use { readError(it) }
        if (error.sessionClosed && token != null) runBlocking { session.expire(token) }
        throw error
    }

    private fun readError(response: Response): ApiException {
        val body = runCatching { ParkyJson.decodeFromString<ErrorBody>(response.body.string()) }.getOrNull()
        return ApiException(response.code, body?.code, body?.message ?: body?.error, body?.fields.orEmpty().associate { it.field to it.message })
    }
}

@Serializable
private data class ErrorBody(
    val code: String? = null,
    val error: String? = null,
    val message: String? = null,
    val fields: List<ErrorField> = emptyList(),
)

@Serializable
private data class ErrorField(val field: String, val message: String)

/** La API envuelve todo en `{ data }`: aquí se quita, salvo en los tipos que lo necesitan entero */
private object ParkyConverter : Converter.Factory() {
    private val whole = setOf(Envelope::class.java, Page::class.java, ReviewPage::class.java)

    override fun responseBodyConverter(type: Type, annotations: Array<out Annotation>, retrofit: Retrofit): Converter<ResponseBody, *> {
        val content = ParkyJson.serializersModule.serializer(type)
        if (getRawType(type) in whole) return Converter<ResponseBody, Any> { read(content, it) }
        val envelope = Envelope.serializer(content)
        return Converter<ResponseBody, Any> { read(envelope, it).data }
    }

    private fun <T> read(type: KSerializer<T>, response: ResponseBody): T {
        val text = response.use { it.string() }
        return try { ParkyJson.decodeFromString(type, text) } catch (e: SerializationException) { throw UnreadableException(e) }
    }

    override fun requestBodyConverter(
        type: Type,
        parameterAnnotations: Array<out Annotation>,
        methodAnnotations: Array<out Annotation>,
        retrofit: Retrofit,
    ): Converter<*, RequestBody> {
        val content = ParkyJson.serializersModule.serializer(type)
        return Converter<Any, RequestBody> { ParkyJson.encodeToString(content, it).toRequestBody("application/json".toMediaType()) }
    }
}

/** OkHttp repite solo lo que se cortó. Una consulta puede repetirse; un envío no: quien envía pregunta qué pasó */
private class SentOnce(private val body: RequestBody) : RequestBody() {
    override fun contentType() = body.contentType()
    override fun contentLength() = body.contentLength()
    override fun writeTo(sink: BufferedSink) = body.writeTo(sink)
    override fun isOneShot() = true
}
