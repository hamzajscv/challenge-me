package com.elvik.challengeme.core.network

import com.elvik.challengeme.BuildConfig
import com.elvik.challengeme.data.model.ApiEnvelope
import com.elvik.challengeme.data.model.AuthData
import com.elvik.challengeme.data.model.RefreshRequest
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import okhttp3.Authenticator
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.Route
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.util.concurrent.TimeUnit

class ApiClient(private val tokens: SecureTokenStore) {
    val json = Json {
        ignoreUnknownKeys = true
        coerceInputValues = true
        isLenient = true
    }

    private val refreshClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .build()

    private val authenticator = Authenticator { route: Route?, response: Response ->
        val refresh = tokens.refreshToken()
        if (refresh.isNullOrBlank() || response.request.header("Authorization")?.startsWith("Bearer refreshed") == true) {
            return@Authenticator null
        }
        try {
            val body = json.encodeToString(RefreshRequest.serializer(), RefreshRequest(refresh))
                .toRequestBody("application/json".toMediaType())
            val request = Request.Builder()
                .url(BuildConfig.API_BASE_URL + "auth/refresh")
                .post(body)
                .header("Content-Type", "application/json")
                .build()
            refreshClient.newCall(request).execute().use { refreshResponse ->
                if (!refreshResponse.isSuccessful) return@use null
                val envelope = json.decodeFromString<ApiEnvelope<AuthData>>(
                    ApiEnvelope.serializer(AuthData.serializer()),
                    refreshResponse.body?.string().orEmpty()
                )
                val session = envelope.data?.session ?: return@use null
                runBlocking { tokens.save(session.accessToken, session.refreshToken) }
                return@Authenticator response.request.newBuilder()
                    .header("Authorization", "Bearer " + session.accessToken)
                    .build()
            }
        } catch (e: Exception) {
            null
        }
        null
    }

    private val okHttp: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .authenticator(authenticator)
        .addInterceptor { chain ->
            val token = tokens.accessToken()
            val request = if (token.isNullOrBlank()) chain.request() else chain.request().newBuilder()
                .header("Authorization", "Bearer $token")
                .build()
            chain.proceed(request)
        }
        .apply {
            if (BuildConfig.DEBUG) {
                addInterceptor(HttpLoggingInterceptor().apply { level = HttpLoggingInterceptor.Level.BASIC })
            }
        }
        .build()

    val api: ApiService by lazy {
        Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL)
            .client(okHttp)
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
            .build()
            .create(ApiService::class.java)
    }
}
