package com.elvik.challengeme.data

import com.elvik.challengeme.data.model.*
import com.elvik.challengeme.domain.model.*

fun ChallengeDto.toDomain() = Challenge(
    id = id, categoryId = categoryId, title = title, description = description,
    instructions = instructions, objective = objective, difficulty = difficulty,
    basePoints = basePoints, submissionType = submissionType,
    evaluationCriteria = evaluationCriteria, tags = tags, expiresAt = expiresAt, status = status,
    questions = questions?.map { QuizQuestion(it.id, it.prompt, it.options) } ?: emptyList(),
    coverImageUrl = coverImageUrl, referenceImages = referenceImages
)

fun CategoryDto.toDomain() = Category(id, name, description, icon, challengeCount)

fun CompetitionDto.toDomain() = Competition(id, kind, title, description, startsAt, endsAt, status, serverTime)

fun LeaderEntryDto.toDomain() = LeaderEntry(userId, username, displayName, points, completions, rank)

fun AchievementDto.toDomain() = Achievement(id, name, description, icon, rewardPoints, unlocked, unlockedAt)

fun NotificationDto.toDomain() = NotificationItem(id, type, title, body, read, created_at)

fun PointTransactionDto.toDomain() = PointEntry(id, amount, reason, referenceType, createdAt)

fun SubmissionDto.toDomain() = SubmissionItem(id, challenge_id, title, kind, status, score, submitted_at)

fun HistoryItemDto.toDomain() = HistoryItem(id, challenge_id, event, title, createdAt)

fun RewardCompetitionDto.toDomain() = RewardCompetition(
    id = id, title = title, totalBudgetMinor = totalBudgetMinor, currency = currency,
    status = status, rules = rules, competitionTitle = competitionTitle ?: title,
    winnerCount = awards.size, awards = awards.map {
        RewardAward(it.id, it.position, it.amountMinor, it.status, it.isPaid)
    }
)
