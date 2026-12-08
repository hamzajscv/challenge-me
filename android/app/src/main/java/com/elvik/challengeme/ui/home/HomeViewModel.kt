package com.elvik.challengeme.ui.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.elvik.challengeme.data.repository.AuthRepository
import com.elvik.challengeme.data.repository.ChallengeRepository
import com.elvik.challengeme.data.repository.CompetitionRepository
import com.elvik.challengeme.data.repository.ProfileRepository
import com.elvik.challengeme.domain.model.*
import com.elvik.challengeme.ui.UiState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

data class HomeData(
    val categories: List<Category> = emptyList(),
    val challenges: List<Challenge> = emptyList(),
    val competitions: List<Competition> = emptyList(),
    val achievements: List<Achievement> = emptyList(),
    val stats: ProfileStats = ProfileStats(0, 0, 0, 0),
    val rank: Int? = null
)

class HomeViewModel(
    private val challenges: ChallengeRepository,
    private val competitions: CompetitionRepository,
    private val profile: ProfileRepository,
    val auth: AuthRepository
) : ViewModel() {
    private val _state = MutableStateFlow(UiState<HomeData>(loading = true))
    val state: StateFlow<UiState<HomeData>> = _state
    val user = auth.currentUser

    fun load(categoryId: String? = null) {
        viewModelScope.launch {
            _state.value = UiState.loading()
            var data = HomeData()
            var offline = false
            var notice: String? = null

            val discovery = challenges.discover(categoryId = categoryId, limit = 20)
            data = data.copy(challenges = discovery.challenges)
            offline = discovery.offline
            if (discovery.notice != null) notice = discovery.notice

            challenges.categories().onSuccess { data = data.copy(categories = it) }
                .onFailure { if (!discovery.offline) notice = notice ?: it.message }
            competitions.competitions().onSuccess { data = data.copy(competitions = it) }
            profile.me().onSuccess { data = data.copy(stats = it.second) }
            profile.achievements().onSuccess { data = data.copy(achievements = it.filter { a -> a.unlocked }.take(4)) }
            competitions.myRank("weekly").onSuccess { data = data.copy(rank = it) }

            _state.value = UiState(data = data, loading = false, offline = offline, notice = notice)
        }
    }
}
