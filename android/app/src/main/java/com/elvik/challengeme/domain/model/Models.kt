package com.elvik.challengeme.domain.model

data class Challenge(
    val id: String,
    val categoryId: String,
    val title: String,
    val description: String,
    val instructions: String,
    val objective: String,
    val difficulty: Int,
    val basePoints: Int,
    val submissionType: String,
    val evaluationCriteria: List<String>,
    val tags: List<String>,
    val expiresAt: String?,
    val status: String,
    val questions: List<QuizQuestion> = emptyList(),
    val coverImageUrl: String? = null,
    val referenceImages: List<String> = emptyList()
)

data class QuizQuestion(val id: String, val prompt: String, val options: List<String>)

data class Category(val id: String, val name: String, val description: String, val icon: String, val challengeCount: Int)

data class Competition(
    val id: String, val kind: String, val title: String, val description: String,
    val startsAt: String, val endsAt: String, val status: String, val serverTime: String
)

data class LeaderEntry(val userId: String, val username: String, val displayName: String, val points: Int, val completions: Int, val rank: Int)

data class LeaderboardData(val scope: String, val entries: List<LeaderEntry>, val computedAt: String?, val myRank: Int?)

data class Achievement(val id: String, val name: String, val description: String, val icon: String, val rewardPoints: Int, val unlocked: Boolean, val unlockedAt: String?)

data class NotificationItem(val id: String, val type: String, val title: String, val body: String, val read: Boolean, val createdAt: String)

data class PointEntry(val id: String, val amount: Int, val reason: String, val referenceType: String, val createdAt: String)

data class SubmissionItem(val id: String, val challengeId: String, val title: String, val kind: String, val status: String, val score: Double?, val submittedAt: String)

data class HistoryItem(val id: String, val challengeId: String, val event: String, val title: String, val createdAt: String)

data class RewardCompetition(
    val id: String, val title: String, val totalBudgetMinor: Int, val currency: String,
    val status: String, val rules: String, val competitionTitle: String,
    val winnerCount: Int, val awards: List<RewardAward>
)

data class RewardAward(val id: String, val position: Int, val amountMinor: Int, val status: String, val isPaid: Boolean)

data class ProfileStats(val totalPoints: Int, val completedChallenges: Int, val achievements: Int, val submissions: Int)

data class DiscoveryResult(val challenges: List<Challenge>, val notice: String?, val offline: Boolean, val nextCursor: String?)
