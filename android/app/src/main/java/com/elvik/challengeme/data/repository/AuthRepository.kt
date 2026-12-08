package com.elvik.challengeme.data.repository

import com.elvik.challengeme.core.network.ApiClient
import com.elvik.challengeme.core.network.SecureTokenStore
import com.elvik.challengeme.core.session.SessionManager
import com.elvik.challengeme.data.model.LoginRequest
import com.elvik.challengeme.data.model.RefreshRequest
import com.elvik.challengeme.data.model.RegisterRequest
import com.elvik.challengeme.data.model.UserDto
import com.elvik.challengeme.domain.model.ProfileStats
import kotlinx.coroutines.flow.Flow

class AuthRepository(
    private val apiClient: ApiClient,
    private val tokens: SecureTokenStore,
    private val session: SessionManager
) {
    val currentUser: Flow<UserDto?> = session.userFlow

    suspend fun isLoggedIn(): Boolean = tokens.accessToken() != null && session.currentUser() != null

    suspend fun register(username: String, email: String, password: String, displayName: String? = null) = callApi {
        apiClient.api.register(RegisterRequest(username, email, password, displayName))
    }.onSuccess { auth ->
        tokens.save(auth.session.accessToken, auth.session.refreshToken)
        session.setUser(auth.user)
    }

    suspend fun login(emailOrUsername: String, password: String) = callApi {
        apiClient.api.login(LoginRequest(emailOrUsername, password))
    }.onSuccess { auth ->
        tokens.save(auth.session.accessToken, auth.session.refreshToken)
        session.setUser(auth.user)
    }

    suspend fun refreshIfNeeded() {
        val refresh = tokens.refreshToken() ?: return
        val result = callApi { apiClient.api.refresh(RefreshRequest(refresh)) }
        result.onSuccess { auth ->
            tokens.save(auth.session.accessToken, auth.session.refreshToken)
            session.setUser(auth.user)
        }
    }

    suspend fun logout() {
        tokens.refreshToken()?.let { runCatching { apiClient.api.logout(RefreshRequest(it)) } }
        tokens.clear()
        session.clearUser()
    }

    suspend fun updateLocalUser(user: UserDto) = session.setUser(user)

    companion object {
        val EMPTY_STATS = ProfileStats(0, 0, 0, 0)
    }
}
