package com.elvik.challengeme.data.repository

import com.elvik.challengeme.core.network.ApiClient
import com.elvik.challengeme.data.toDomain
import com.elvik.challengeme.data.local.AppDatabase
import com.elvik.challengeme.data.local.CachedChallenge
import com.elvik.challengeme.data.local.HistoryEvent
import com.elvik.challengeme.data.model.*
import com.elvik.challengeme.domain.model.*
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import java.io.File

class ChallengeRepository(
    private val apiClient: ApiClient,
    private val db: AppDatabase,
    private val json: Json
) {
    private val api get() = apiClient.api

    suspend fun categories(): Result<List<Category>> = callApi { api.categories() }
        .map { it.categories.map { c -> c.toDomain() } }

    suspend fun discover(categoryId: String? = null, limit: Int = 16, competitionId: String? = null): DiscoveryResult {
        val remote = callApi { api.discover(categoryId = categoryId, limit = limit, competitionId = competitionId) }
        if (remote.isSuccess) {
            val data = remote.getOrThrow()
            val challenges = data.challenges.map { it.toDomain() }
            db.challengeDao().upsertAll(data.challenges.map {
                CachedChallenge(it.id, it.categoryId, it.title, json.encodeToString(it))
            })
            db.challengeDao().insertHistory(data.challenges.map {
                HistoryEvent(challengeId = it.id, event = "shown", title = it.title, createdAt = System.currentTimeMillis().toString())
            })
            return DiscoveryResult(challenges, data.notice?.message, false, data.nextCursor)
        }
        // Honest offline fallback: only locally cached challenges, clearly marked as unconfirmed.
        val shown = db.challengeDao().shownIds().toSet()
        val cached = if (categoryId.isNullOrBlank()) db.challengeDao().cached(limit * 3)
        else db.challengeDao().cachedByCategory(categoryId, limit * 3)
        val unseen = cached.filter { it.id !in shown }.take(limit).mapNotNull { row ->
            runCatching { json.decodeFromString<ChallengeDto>(row.payload).toDomain() }.getOrNull()
        }
        return DiscoveryResult(
            unseen,
            "Offline: showing locally cached challenges. They are not confirmed live and may already have been presented elsewhere.",
            true,
            null
        )
    }

    suspend fun detail(id: String): Result<Challenge> = callApi { api.challenge(id) }
        .map { it.challenge.toDomain() }
        .recoverCatching { error ->
            val row = db.challengeDao().cached(500).firstOrNull { it.id == id }
                ?: throw error
            json.decodeFromString<ChallengeDto>(row.payload).toDomain()
        }

    suspend fun open(id: String, title: String) {
        db.challengeDao().insertHistory(listOf(HistoryEvent(challengeId = id, event = "opened", title = title, createdAt = System.currentTimeMillis().toString())))
        runCatching { api.openChallenge(id) }
    }

    suspend fun start(id: String, competitionId: String? = null) = callApi { api.startChallenge(id, StartRequest(competitionId)) }

    suspend fun submit(id: String, kind: String, answers: Map<String, String>, competitionId: String? = null, mediaIds: List<String>? = null) =
        callApi {
            api.submitChallenge(
                id, SubmitRequest(
                    kind = kind,
                    content = answers.mapValues { kotlinx.serialization.json.JsonPrimitive(it.value) },
                    competitionId = competitionId,
                    mediaIds = mediaIds
                )
            )
        }

    suspend fun skip(id: String, title: String) {
        db.challengeDao().insertHistory(listOf(HistoryEvent(challengeId = id, event = "skipped", title = title, createdAt = System.currentTimeMillis().toString())))
        runCatching { api.skipChallenge(id) }
    }

    suspend fun history(): Result<List<HistoryItem>> = callApi { api.history() }.map { data ->
        data.history.map { it.toDomain() }
    }.recoverCatching {
        db.challengeDao().history(200).map {
            HistoryItem("", it.challengeId, it.event, it.title, it.createdAt)
        }
    }

    suspend fun uploadMedia(path: String, mime: String): Result<MediaDto> = callApi {
        val file = File(path)
        val part = MultipartBody.Part.createFormData("file", file.name, file.asRequestBody(mime.toMediaTypeOrNull()))
        api.uploadMedia(part)
    }
}
