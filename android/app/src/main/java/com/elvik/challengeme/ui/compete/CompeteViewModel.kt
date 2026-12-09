package com.elvik.challengeme.ui.compete

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.elvik.challengeme.data.repository.CompetitionRepository
import com.elvik.challengeme.domain.model.Challenge
import com.elvik.challengeme.domain.model.Competition
import com.elvik.challengeme.domain.model.LeaderboardData
import com.elvik.challengeme.ui.UiState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch

data class CompeteData(
    val competitions: List<Competition> = emptyList(),
    val selected: Competition? = null,
    val challenges: List<Challenge> = emptyList(),
    val leaderboard: LeaderboardData? = null,
    val joined: Boolean = false
)

class CompeteViewModel(private val repository: CompetitionRepository) : ViewModel() {
    private val _state = MutableStateFlow(UiState<CompeteData>(loading = true))
    val state = _state
    val message = MutableStateFlow<String?>(null)
    val joining = MutableStateFlow(false)

    fun load() {
        viewModelScope.launch {
            _state.value = UiState.loading()
            repository.competitions()
                .onSuccess { list ->
                    val active = list.firstOrNull { it.status == "active" } ?: list.firstOrNull()
                    var data = CompeteData(competitions = list, selected = active)
                    if (active != null) {
                        repository.eligibleChallenges(active.id).onSuccess { data = data.copy(challenges = it) }
                        repository.leaderboard("competition", competitionId = active.id)
                            .onSuccess { data = data.copy(leaderboard = it) }
                    }
                    _state.value = UiState.of(data)
                }
                .onFailure { _state.value = UiState.error(it.message ?: "Could not load competitions") }
        }
    }

    fun select(competition: Competition) {
        viewModelScope.launch {
            var data = CompeteData(competitions = _state.value.data?.competitions ?: emptyList(), selected = competition, joined = false)
            repository.eligibleChallenges(competition.id).onSuccess { data = data.copy(challenges = it) }
            repository.leaderboard("competition", competitionId = competition.id).onSuccess { data = data.copy(leaderboard = it) }
            _state.value = UiState.of(data)
        }
    }

    fun join() {
        val id = _state.value.data?.selected?.id ?: return
        if (joining.value) return
        viewModelScope.launch {
            joining.value = true
            message.value = null
            repository.join(id)
                .onSuccess {
                    // Reflect the registration immediately: the button becomes a
                    // confirmation and the competition leaderboard is refreshed.
                    _state.value.data?.let { _state.value = UiState.of(it.copy(joined = true)) }
                    repository.leaderboard("competition", competitionId = id)
                        .onSuccess { board ->
                            _state.value.data?.let { current ->
                                if (current.selected?.id == id) _state.value = UiState.of(current.copy(leaderboard = board))
                            }
                        }
                }
                .onFailure { message.value = it.message ?: "Could not join competition" }
            joining.value = false
        }
    }
}
