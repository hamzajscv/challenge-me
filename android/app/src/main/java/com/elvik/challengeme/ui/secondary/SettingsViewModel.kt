package com.elvik.challengeme.ui.secondary

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.elvik.challengeme.core.session.SessionManager
import kotlinx.coroutines.launch

class SettingsViewModel(private val session: SessionManager) : ViewModel() {
    val themeMode = session.themeFlow
    val currentUser = session.userFlow

    fun setTheme(mode: Int) {
        viewModelScope.launch { session.setTheme(mode) }
    }
}
