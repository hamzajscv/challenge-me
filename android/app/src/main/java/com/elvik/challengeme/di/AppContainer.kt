package com.elvik.challengeme.di

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import com.elvik.challengeme.core.network.ApiClient
import com.elvik.challengeme.core.network.SecureTokenStore
import com.elvik.challengeme.core.session.SessionManager
import com.elvik.challengeme.data.local.AppDatabase
import com.elvik.challengeme.data.repository.AuthRepository
import com.elvik.challengeme.data.repository.ChallengeRepository
import com.elvik.challengeme.data.repository.CompetitionRepository
import com.elvik.challengeme.data.repository.ProfileRepository
import com.elvik.challengeme.ui.auth.AuthViewModel
import com.elvik.challengeme.ui.categories.CategoriesViewModel
import com.elvik.challengeme.ui.challenge.ChallengeDetailViewModel
import com.elvik.challengeme.ui.compete.CompeteViewModel
import com.elvik.challengeme.ui.home.HomeViewModel
import com.elvik.challengeme.ui.leaderboard.LeaderboardViewModel
import com.elvik.challengeme.ui.profile.ProfileViewModel
import com.elvik.challengeme.ui.secondary.SecondaryViewModel
import com.elvik.challengeme.ui.secondary.SettingsViewModel
import kotlinx.serialization.json.Json

class AppContainer(context: Context) {
    private val app = context.applicationContext
    val json = Json { ignoreUnknownKeys = true; coerceInputValues = true; isLenient = true }
    val tokens = SecureTokenStore(app)
    val apiClient = ApiClient(tokens)
    val session = SessionManager(app, json)
    val database = AppDatabase.get(app)

    val auth = AuthRepository(apiClient, tokens, session)
    val challenges = ChallengeRepository(apiClient, database, json)
    val competitions = CompetitionRepository(apiClient)
    val profile = ProfileRepository(apiClient)

    val viewModelFactory = object : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T = when {
            modelClass.isAssignableFrom(AuthViewModel::class.java) -> AuthViewModel(auth) as T
            modelClass.isAssignableFrom(HomeViewModel::class.java) -> HomeViewModel(challenges, competitions, profile, auth) as T
            modelClass.isAssignableFrom(CategoriesViewModel::class.java) -> CategoriesViewModel(challenges) as T
            modelClass.isAssignableFrom(ChallengeDetailViewModel::class.java) -> ChallengeDetailViewModel(challenges) as T
            modelClass.isAssignableFrom(CompeteViewModel::class.java) -> CompeteViewModel(competitions) as T
            modelClass.isAssignableFrom(LeaderboardViewModel::class.java) -> LeaderboardViewModel(competitions) as T
            modelClass.isAssignableFrom(ProfileViewModel::class.java) -> ProfileViewModel(profile, auth) as T
            modelClass.isAssignableFrom(SecondaryViewModel::class.java) -> SecondaryViewModel(profile, competitions) as T
            modelClass.isAssignableFrom(SettingsViewModel::class.java) -> SettingsViewModel(session) as T
            else -> throw IllegalArgumentException("Unknown ViewModel: ${modelClass.name}")
        }
    }

    suspend fun initialize() {
        tokens.load()
    }
}
