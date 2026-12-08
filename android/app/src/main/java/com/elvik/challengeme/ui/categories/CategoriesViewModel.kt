package com.elvik.challengeme.ui.categories

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.elvik.challengeme.data.repository.ChallengeRepository
import com.elvik.challengeme.domain.model.Category
import com.elvik.challengeme.ui.UiState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch

class CategoriesViewModel(private val repository: ChallengeRepository) : ViewModel() {
    private val _state = MutableStateFlow(UiState<List<Category>>(loading = true))
    val state = _state

    fun load() {
        viewModelScope.launch {
            _state.value = UiState.loading()
            repository.categories().onSuccess { _state.value = UiState.of(it) }
                .onFailure { _state.value = UiState.error(it.message ?: "Could not load categories") }
        }
    }
}
