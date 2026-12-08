package com.elvik.challengeme.ui

data class UiState<T>(
    val loading: Boolean = false,
    val data: T? = null,
    val error: String? = null,
    val offline: Boolean = false,
    val notice: String? = null
) {
    companion object {
        fun <T> loading() = UiState<T>(loading = true)
        fun <T> of(value: T) = UiState(data = value)
        fun <T> error(message: String) = UiState<T>(error = message)
    }
}
