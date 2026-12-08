package com.elvik.challengeme.data.repository

import com.elvik.challengeme.core.network.ApiClient
import com.elvik.challengeme.data.toDomain
import com.elvik.challengeme.data.model.NotificationPreferences
import com.elvik.challengeme.data.model.PreferencesRequest
import com.elvik.challengeme.data.model.ProfileUpdateRequest
import com.elvik.challengeme.data.model.ReportRequest
import com.elvik.challengeme.data.model.UserDto
import com.elvik.challengeme.domain.model.*

class ProfileRepository(private val apiClient: ApiClient) {
    private val api get() = apiClient.api

    suspend fun me(): Result<Pair<UserDto, ProfileStats>> = callApi { api.me() }
        .map { it.user to ProfileStats(it.stats.totalPoints, it.stats.completedChallenges, it.stats.achievements, it.stats.submissions) }

    suspend fun publicProfile(username: String) = callApi { api.publicProfile(username) }

    suspend fun updateProfile(displayName: String? = null, bio: String? = null, country: String? = null, locale: String? = null) =
        callApi { api.updateMe(ProfileUpdateRequest(displayName, bio, country, locale)) }

    suspend fun deleteAccount() = callApi { api.deleteMe() }

    suspend fun achievements(): Result<List<Achievement>> = callApi { api.achievements() }
        .map { it.achievements.map { a -> a.toDomain() } }

    suspend fun points(): Result<Pair<Int, List<PointEntry>>> = callApi { api.points() }
        .map { it.balance to it.transactions.map { t -> t.toDomain() } }

    suspend fun submissions(): Result<List<SubmissionItem>> = callApi { api.submissions() }
        .map { it.submissions.map { s -> s.toDomain() } }

    suspend fun awards(): Result<List<RewardAward>> = callApi { api.awards() }
        .map { it.awards.map { a -> RewardAward(a.id, a.position, a.amountMinor, a.status, a.isPaid) } }

    suspend fun notifications(): Result<Pair<List<NotificationItem>, Int>> = callApi { api.notifications() }
        .map { it.notifications.map { n -> n.toDomain() } to it.unread }

    suspend fun unreadCount(): Result<Int> = callApi { api.unreadCount() }.map { it.unread }

    suspend fun markAllRead() = callApi { api.readAll() }

    suspend fun preferences(): Result<NotificationPreferences> = callApi { api.preferences() }

    suspend fun updatePreferences(inApp: Boolean, push: Boolean, email: Boolean) =
        callApi { api.updatePreferences(PreferencesRequest(inApp, push, email)) }

    suspend fun history(): Result<List<HistoryItem>> = callApi { api.history() }
        .map { data -> data.history.map { it.toDomain() } }

    suspend fun report(targetType: String, targetId: String, reason: String, details: String? = null) =
        callApi { api.report(ReportRequest(targetType, targetId, reason, details)) }
}
