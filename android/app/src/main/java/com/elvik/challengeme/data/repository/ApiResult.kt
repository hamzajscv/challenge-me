package com.elvik.challengeme.data.repository

import com.elvik.challengeme.data.model.ApiEnvelope
import com.elvik.challengeme.data.model.ApiError
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.Json
import retrofit2.HttpException
import java.io.IOException

class ApiException(message: String, val code: String = "") : Exception(message)

private val errorJson = Json { ignoreUnknownKeys = true; coerceInputValues = true }

private fun parseHttpError(e: HttpException): ApiException {
    val raw = runCatching { e.response()?.errorBody()?.string() }.getOrNull() ?: ""
    val parsed = runCatching {
        errorJson.decodeFromString<ApiEnvelope<ApiError>>(raw)
    }.getOrNull()?.error
    return if (parsed?.message.isNullOrBlank()) {
        ApiException("SERVER_ERROR_${e.code()}", "HTTP_${e.code()}")
    } else {
        ApiException(parsed.message, parsed.code)
    }
}

suspend fun <T> callApi(block: suspend () -> ApiEnvelope<T>): Result<T> = try {
    val response = block()
    if (response.success && response.data != null) {
        Result.success(response.data)
    } else {
        Result.failure(ApiException(response.error?.message ?: "SERVER_ERROR", response.error?.code ?: ""))
    }
} catch (e: CancellationException) {
    throw e
} catch (e: HttpException) {
    Result.failure(parseHttpError(e))
} catch (e: IOException) {
    // Includes CLEARTEXT policy failures, refused connections and DNS failures.
    // UI layers map NETWORK_ERROR to a localized, actionable message.
    Result.failure(ApiException("NETWORK_ERROR", "NETWORK_ERROR"))
} catch (e: Exception) {
    Result.failure(e)
}
