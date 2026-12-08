package com.elvik.challengeme.ui.profile

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.elvik.challengeme.data.model.UserDto
import com.elvik.challengeme.data.repository.AuthRepository
import com.elvik.challengeme.data.repository.ProfileRepository
import com.elvik.challengeme.domain.model.*
import com.elvik.challengeme.ui.UiState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch

data class ProfileData(
    val user: UserDto? = null,
    val stats: ProfileStats = ProfileStats(0, 0, 0, 0),
    val achievements: List<Achievement> = emptyList(),
    val points: List<PointEntry> = emptyList(),
    val submissions: List<SubmissionItem> = emptyList(),
    val awards: List<RewardAward> = emptyList()
)

class ProfileViewModel(
    private val profile: ProfileRepository,
    private val auth: AuthRepository
) : ViewModel() {
    private val _state = MutableStateFlow(UiState<ProfileData>(loading = true))
    val state = _state
    val message = MutableStateFlow<String?>(null)

    fun load() {
        viewModelScope.launch {
            _state.value = UiState.loading()
            var data = ProfileData()
            profile.me().onSuccess { data = data.copy(user = it.first, stats = it.second) }
            profile.achievements().onSuccess { data = data.copy(achievements = it) }
            profile.points().onSuccess { data = data.copy(points = it.second.take(20)) }
            profile.submissions().onSuccess { data = data.copy(submissions = it.take(20)) }
            profile.awards().onSuccess { data = data.copy(awards = it) }
            _state.value = UiState.of(data)
        }
    }

    fun updateProfile(displayName: String, bio: String, country: String, locale: String) {
        viewModelScope.launch {
            profile.updateProfile(displayName.ifBlank { null }, bio.ifBlank { null }, country.ifBlank { null }, locale)
                .onSuccess {
                    message.value = "Profile updated"
                    load()
                }
                .onFailure { message.value = it.message }
        }
    }

    fun deleteAccount(onDone: () -> Unit) {
        viewModelScope.launch {
            profile.deleteAccount().onSuccess {
                auth.logout()
                onDone()
            }.onFailure { message.value = it.message }
        }
    }

    fun logout(onDone: () -> Unit) {
        viewModelScope.launch { auth.logout(); onDone() }
    }
}
