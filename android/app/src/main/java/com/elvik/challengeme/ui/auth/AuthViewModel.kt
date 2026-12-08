package com.elvik.challengeme.ui.auth

import androidx.compose.runtime.mutableStateOf
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.elvik.challengeme.data.repository.AuthRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

class AuthViewModel(private val auth: AuthRepository) : ViewModel() {
    val email = mutableStateOf("")
    val username = mutableStateOf("")
    val password = mutableStateOf("")
    val displayName = mutableStateOf("")
    val isRegistering = mutableStateOf(false)
    val busy = MutableStateFlow(false)
    val error = MutableStateFlow<String?>(null)
    val user = auth.currentUser

    fun toggleMode() { isRegistering.value = !isRegistering.value; error.value = null }

    fun submit(onSuccess: () -> Unit) {
        error.value = null
        viewModelScope.launch {
            busy.value = true
            val result = if (isRegistering.value) {
                auth.register(username.value.trim(), email.value.trim(), password.value, displayName.value.ifBlank { null })
            } else {
                auth.login(email.value.trim().ifBlank { username.value.trim() }, password.value)
            }
            busy.value = false
            result.onSuccess { onSuccess() }.onFailure { error.value = it.message ?: "Sign in failed" }
        }
    }

    fun logout(onDone: () -> Unit) {
        viewModelScope.launch { auth.logout(); onDone() }
    }
}
