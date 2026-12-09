package com.elvik.challengeme.data.model

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

@Serializable
data class ApiError(val code: String = "", val message: String = "", val details: JsonElement? = null)

@Serializable
data class ApiEnvelope<T>(
    val success: Boolean = true,
    val data: T? = null,
    val error: ApiError? = null
)

@Serializable
data class SessionDto(
    val accessToken: String,
    val refreshToken: String,
    val expiresIn: Int = 900,
    val tokenType: String = "Bearer"
)

@Serializable
data class UserDto(
    val id: String = "",
    val username: String = "",
    val email: String = "",
    val displayName: String = "",
    val role: String = "user",
    val status: String = "active",
    val avatarUrl: String? = null,
    val createdAt: String = "",
    val bio: String = "",
    val country: String = "",
    val locale: String = "en"
)

@Serializable
data class AuthData(val user: UserDto, val session: SessionDto)

@Serializable
data class RegisterRequest(val username: String, val email: String, val password: String, val displayName: String? = null)
@Serializable
data class LoginRequest(val emailOrUsername: String, val password: String)
@Serializable
data class RefreshRequest(val refreshToken: String)
@Serializable
data class StartRequest(val competitionId: String? = null)
@Serializable
data class SubmitRequest(
    val kind: String,
    val content: Map<String, JsonElement>,
    val competitionId: String? = null,
    val mediaIds: List<String>? = null
)
@Serializable
data class ReportRequest(val targetType: String, val targetId: String, val reason: String, val details: String? = null)
@Serializable
data class ProfileUpdateRequest(
    val displayName: String? = null,
    val bio: String? = null,
    val country: String? = null,
    val locale: String? = null,
    val avatarUrl: String? = null
)
@Serializable
data class MediaDto(val id: String, val mimeType: String, val sizeBytes: Int, val status: String)

@Serializable
data class SubcategoryDto(val id: String = "", val name: String = "", val nameFr: String? = null, val nameAr: String? = null)
@Serializable
data class CategoryDto(
    val id: String, val name: String, val nameFr: String? = null, val nameAr: String? = null,
    val description: String = "", val icon: String = "", val challengeCount: Int = 0,
    val subcategories: List<SubcategoryDto> = emptyList()
)
@Serializable
data class CategoryListData(val categories: List<CategoryDto> = emptyList())

@Serializable
data class QuizQuestionDto(val id: String = "", val prompt: String = "", val options: List<String> = emptyList(), val kind: String? = null, val timeLimitSeconds: Int? = null)

@Serializable
data class ChallengeDto(
    val id: String,
    val categoryId: String = "",
    val subcategoryId: String? = null,
    val title: String,
    val description: String = "",
    val instructions: String = "",
    val objective: String = "",
    val scenario: String = "",
    val constraints: JsonElement? = null,
    val difficulty: Int = 1,
    val basePoints: Int = 0,
    val submissionType: String = "text",
    val submissionSpec: JsonElement? = null,
    val evaluationCriteria: List<String> = emptyList(),
    val tags: List<String> = emptyList(),
    val language: String = "en",
    val version: Int = 1,
    val expiresAt: String? = null,
    val status: String = "new",
    val questions: List<QuizQuestionDto>? = null,
    val coverImageUrl: String? = null,
    val referenceImages: List<String> = emptyList()
)

@Serializable
data class DiscoveryData(
    val challenges: List<ChallengeDto> = emptyList(),
    val nextCursor: String? = null,
    val searchedOtherCategories: Boolean = false,
    val notice: DiscoveryNotice? = null
)
@Serializable
data class DiscoveryNotice(val code: String = "", val message: String = "")
@Serializable
data class ChallengeDetailData(val challenge: ChallengeDto)
@Serializable
data class StartData(val participationId: String = "", val status: String = "", val startedAt: String = "")
@Serializable
data class SubmitData(
    val submissionId: String = "",
    val status: String = "",
    val score: Double? = null,
    val pointsAwarded: Int = 0,
    val message: String = "",
    val unlockedAchievements: List<AchievementDto> = emptyList()
)

@Serializable
data class HistoryItemDto(val id: String = "", val event: String = "", val createdAt: String = "", val challenge_id: String = "", val title: String = "", val category_id: String = "")

@Serializable
data class HistoryData(val history: List<HistoryItemDto> = emptyList())

@Serializable
data class CompetitionDto(
    val id: String, val kind: String = "weekly", val title: String = "", val description: String = "",
    val startsAt: String = "", val endsAt: String = "", val status: String = "upcoming",
    val eligibleCategories: List<String> = emptyList(), val serverTime: String = "",
    val challenges: List<CompetitionChallengeDto> = emptyList()
)
@Serializable
data class CompetitionChallengeDto(val id: String = "", val title: String = "")
@Serializable
data class CompetitionListData(val competitions: List<CompetitionDto> = emptyList())
@Serializable
data class CompetitionDetailData(val competition: CompetitionDto)
@Serializable
data class JoinedData(val joined: Boolean = true)

@Serializable
data class LeaderEntryDto(
    val userId: String = "", val username: String = "", val displayName: String = "",
    val avatarUrl: String? = null, val points: Int = 0, val completions: Int = 0, val rank: Int = 0
)
@Serializable
data class MyRankDto(val rank: Int? = null, val total: Int = 0, val entry: LeaderEntryDto? = null, val scope: String = "")
@Serializable
data class LeaderboardData(
    val scope: String = "", val entries: List<LeaderEntryDto> = emptyList(),
    val computedAt: String? = null, val myRank: MyRankDto? = null
)

@Serializable
data class StatsDto(val totalPoints: Int = 0, val completedChallenges: Int = 0, val achievements: Int = 0, val submissions: Int = 0)
@Serializable
data class MeData(val user: UserDto, val stats: StatsDto = StatsDto())
@Serializable
data class PublicProfileData(val profile: PublicProfileDto)
@Serializable
data class PublicProfileDto(
    val username: String = "", val displayName: String = "", val avatarUrl: String? = null,
    val bio: String = "", val country: String = "", val joinedAt: String = "",
    val points: Int = 0, val completedChallenges: Int = 0, val achievements: List<AchievementDto> = emptyList()
)

@Serializable
data class PointTransactionDto(
    val id: String = "", val amount: Int = 0, val reason: String = "", val referenceType: String = "",
    val referenceId: String = "", val competitionId: String? = null, val createdAt: String = ""
)
@Serializable
data class PointsData(val balance: Int = 0, val transactions: List<PointTransactionDto> = emptyList())

@Serializable
data class SubmissionDto(
    val id: String = "", val challenge_id: String = "", val title: String = "", val kind: String = "",
    val status: String = "", val score: Double? = null, val submitted_at: String = "", val evaluation: JsonElement? = null
)
@Serializable
data class SubmissionsData(val submissions: List<SubmissionDto> = emptyList())

@Serializable
data class AchievementDto(
    val id: String = "", val name: String = "", val nameFr: String? = null, val nameAr: String? = null,
    val description: String = "", val icon: String = "", val rewardPoints: Int = 0,
    val criteria: JsonElement? = null, val unlocked: Boolean = false, val unlockedAt: String? = null
)
@Serializable
data class AchievementsData(val achievements: List<AchievementDto> = emptyList())

@Serializable
data class NotificationDto(
    val id: String = "", val type: String = "", val title: String = "", val body: String = "",
    val data: JsonElement? = null, val read: Boolean = false, val read_at: String? = null, val created_at: String = ""
)
@Serializable
data class NotificationsData(val notifications: List<NotificationDto> = emptyList(), val unread: Int = 0)
@Serializable
data class UnreadData(val unread: Int = 0)

@Serializable
data class NotificationPreferences(
    val in_app_enabled: Boolean = true, val push_enabled: Boolean = false,
    val email_enabled: Boolean = false, val types: JsonElement? = null
)
@Serializable
data class PreferencesRequest(val inApp: Boolean = true, val push: Boolean = false, val email: Boolean = false)

@Serializable
data class RewardAwardDto(
    val id: String = "", val userId: String = "", val position: Int = 0,
    val amountMinor: Int = 0, val status: String = "", val approvedAt: String? = null, val paidAt: String? = null,
    val isPaid: Boolean = false, val title: String? = null, val currency: String? = null, val competitionTitle: String? = null
)
@Serializable
data class RewardAllocationDto(val id: String = "", val position: Int = 0, val amountMinor: Int = 0)
@Serializable
data class RewardCompetitionDto(
    val id: String = "", val competitionId: String = "", val title: String = "", val totalBudgetMinor: Int = 0,
    val currency: String = "MAD", val status: String = "draft", val rules: String = "",
    val competitionTitle: String? = null, val competitionStatus: String? = null,
    val allocations: List<RewardAllocationDto> = emptyList(), val awards: List<RewardAwardDto> = emptyList()
)
@Serializable
data class RewardsData(val competitions: List<RewardCompetitionDto> = emptyList())
@Serializable
data class AwardsData(val awards: List<RewardAwardDto> = emptyList())

@Serializable
data class ReportData(val id: String = "", val status: String = "", val created_at: String = "")
