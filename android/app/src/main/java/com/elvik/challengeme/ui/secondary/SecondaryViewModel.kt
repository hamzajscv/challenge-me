package com.elvik.challengeme.ui.secondary

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.elvik.challengeme.data.repository.CompetitionRepository
import com.elvik.challengeme.data.repository.ProfileRepository
import com.elvik.challengeme.domain.model.HistoryItem
import com.elvik.challengeme.domain.model.NotificationItem
import com.elvik.challengeme.domain.model.RewardCompetition
import com.elvik.challengeme.ui.UiState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch

data class SecondaryData(
    val rewards: List<RewardCompetition> = emptyList(),
    val notifications: List<NotificationItem> = emptyList(),
    val unread: Int = 0,
    val history: List<HistoryItem> = emptyList()
)

class SecondaryViewModel(
    private val profile: ProfileRepository,
    private val competitions: CompetitionRepository
) : ViewModel() {
    private val _state = MutableStateFlow(UiState<SecondaryData>(loading = true))
    val state = _state
    val message = MutableStateFlow<String?>(null)

    fun load() {
        viewModelScope.launch {
            _state.value = UiState.loading()
            var data = SecondaryData()
            competitions.rewards().onSuccess { data = data.copy(rewards = it) }
            profile.notifications().onSuccess { data = data.copy(notifications = it.first, unread = it.second) }
            profile.history().onSuccess { data = data.copy(history = it) }
            _state.value = UiState.of(data)
        }
    }

    fun markAllRead() {
        viewModelScope.launch {
            profile.markAllRead().onSuccess {
                _state.value = UiState.of(_state.value.data?.copy(unread = 0) ?: SecondaryData())
            }
        }
    }

    fun report(targetType: String, targetId: String, reason: String) {
        viewModelScope.launch {
            profile.report(targetType, targetId, reason)
                .onSuccess { message.value = "Report sent for review" }
                .onFailure { message.value = it.message }
        }
    }
}
