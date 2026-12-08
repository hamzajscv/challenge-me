package com.elvik.challengeme.data.repository

import com.elvik.challengeme.core.network.ApiClient
import com.elvik.challengeme.data.toDomain
import com.elvik.challengeme.domain.model.Category
import com.elvik.challengeme.domain.model.Challenge
import com.elvik.challengeme.domain.model.Competition
import com.elvik.challengeme.domain.model.LeaderboardData
import com.elvik.challengeme.domain.model.LeaderEntry

class CompetitionRepository(private val apiClient: ApiClient) {
    private val api get() = apiClient.api

    suspend fun categories(): Result<List<Category>> = callApi { api.categories() }
        .map { it.categories.map { c -> c.toDomain() } }

    suspend fun competitions(status: String? = null): Result<List<Competition>> = callApi {
        api.competitions(status)
    }.map { it.competitions.map { c -> c.toDomain() } }

    suspend fun competition(id: String): Result<Competition> = callApi { api.competition(id) }
        .map { it.competition.toDomain() }

    suspend fun eligibleChallenges(id: String): Result<List<Challenge>> = callApi { api.competitionChallenges(id) }
        .map { it.challenges.map { c -> c.toDomain() } }

    suspend fun join(id: String) = callApi { api.joinCompetition(id) }

    suspend fun leaderboard(type: String, categoryId: String? = null, competitionId: String? = null) =
        callApi { api.leaderboard(type, categoryId, competitionId) }.map { data ->
            LeaderboardData(
                scope = data.scope,
                entries = data.entries.map { it.toDomain() },
                computedAt = data.computedAt,
                myRank = data.myRank?.rank
            )
        }

    suspend fun myRank(type: String, categoryId: String? = null, competitionId: String? = null) =
        callApi { api.myRank(type, categoryId, competitionId) }.map { it.rank }

    suspend fun rewards() = callApi { api.rewards() }
        .map { it.competitions.map { r -> r.toDomain() } }
}
