package com.elvik.challengeme.core.session

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.elvik.challengeme.data.model.UserDto
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.sessionDataStore: DataStore<Preferences> by preferencesDataStore(name = "session")

class SessionManager(private val context: Context, private val json: Json) {
    private val userKey = stringPreferencesKey("current_user")
    private val themeKey = intPreferencesKey("theme_mode") // 0 system, 1 dark, 2 light
    private val onboardedKey = booleanPreferencesKey("onboarded")

    val userFlow: Flow<UserDto?> = context.sessionDataStore.data.map { prefs ->
        prefs[userKey]?.let { runCatching { json.decodeFromString<UserDto>(it) }.getOrNull() }
    }
    val themeFlow: Flow<Int> = context.sessionDataStore.data.map { it[themeKey] ?: 0 }
    val onboardedFlow: Flow<Boolean> = context.sessionDataStore.data.map { it[onboardedKey] ?: false }

    suspend fun currentUser(): UserDto? = userFlow.first()

    suspend fun setUser(user: UserDto) {
        context.sessionDataStore.edit { it[userKey] = json.encodeToString(user) }
    }

    suspend fun clearUser() {
        context.sessionDataStore.edit { it.remove(userKey) }
    }

    suspend fun setTheme(mode: Int) {
        context.sessionDataStore.edit { it[themeKey] = mode }
    }

    suspend fun markOnboarded() {
        context.sessionDataStore.edit { it[onboardedKey] = true }
    }
}
