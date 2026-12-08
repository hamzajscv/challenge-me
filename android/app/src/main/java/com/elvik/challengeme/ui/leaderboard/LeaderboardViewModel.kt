package com.elvik.challengeme.ui.leaderboard

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.elvik.challengeme.data.repository.CompetitionRepository
import com.elvik.challengeme.domain.model.Category
import com.elvik.challengeme.domain.model.Competition
import com.elvik.challengeme.domain.model.LeaderboardData
import com.elvik.challengeme.ui.UiState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch

class LeaderboardViewModel(private val repository: CompetitionRepository) : ViewModel() {
    private val _state = MutableStateFlow(UiState<LeaderboardData>(loading = true))
    val state = _state
    val type = MutableStateFlow("weekly")
    val categories = MutableStateFlow<List<Category>>(emptyList())
    val competitions = MutableStateFlow<List<Competition>>(emptyList())
    val selectedCategory = MutableStateFlow<String?>(null)
    val selectedCompetition = MutableStateFlow<String?>(null)

    fun prepareOptions() {
        viewModelScope.launch {
            repository.categories().onSuccess { categories.value = it }
            repository.competitions().onSuccess { competitions.value = it }
        }
    }

    fun load(newType: String = type.value, categoryId: String? = null, competitionId: String? = null) {
        type.value = newType
        viewModelScope.launch {
            _state.value = UiState.loading()
            repository.leaderboard(newType, categoryId, competitionId)
                .onSuccess { _state.value = UiState.of(it) }
                .onFailure { _state.value = UiState.error(it.message ?: "Could not load leaderboard") }
        }
    }

    fun setCategory(id: String?) {
        selectedCategory.value = id
        load("category", categoryId = id)
    }

    fun setCompetition(id: String?) {
        selectedCompetition.value = id
        load("competition", competitionId = id)
    }
}
