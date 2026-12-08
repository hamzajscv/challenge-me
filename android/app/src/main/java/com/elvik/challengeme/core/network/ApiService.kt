package com.elvik.challengeme.core.network

import com.elvik.challengeme.data.model.*
import okhttp3.MultipartBody
import retrofit2.http.*

interface ApiService {
    @POST("auth/register") suspend fun register(@Body body: RegisterRequest): ApiEnvelope<AuthData>
    @POST("auth/login") suspend fun login(@Body body: LoginRequest): ApiEnvelope<AuthData>
    @POST("auth/refresh") suspend fun refresh(@Body body: RefreshRequest): ApiEnvelope<AuthData>
    @POST("auth/logout") suspend fun logout(@Body body: RefreshRequest): ApiEnvelope<kotlinx.serialization.json.JsonElement>

    @GET("categories") suspend fun categories(): ApiEnvelope<CategoryListData>

    @GET("challenges")
    suspend fun discover(
        @Query("categoryId") categoryId: String? = null,
        @Query("difficulty") difficulty: Int? = null,
        @Query("submissionType") submissionType: String? = null,
        @Query("limit") limit: Int = 16,
        @Query("cursor") cursor: String? = null,
        @Query("competitionId") competitionId: String? = null
    ): ApiEnvelope<DiscoveryData>

    @GET("challenges/{id}") suspend fun challenge(@Path("id") id: String): ApiEnvelope<ChallengeDetailData>
    @POST("challenges/{id}/open") suspend fun openChallenge(@Path("id") id: String): ApiEnvelope<kotlinx.serialization.json.JsonElement>
    @POST("challenges/{id}/start") suspend fun startChallenge(@Path("id") id: String, @Body body: StartRequest): ApiEnvelope<StartData>
    @POST("challenges/{id}/submit") suspend fun submitChallenge(@Path("id") id: String, @Body body: SubmitRequest): ApiEnvelope<SubmitData>
    @POST("challenges/{id}/skip") suspend fun skipChallenge(@Path("id") id: String): ApiEnvelope<kotlinx.serialization.json.JsonElement>

    @Multipart
    @POST("media")
    suspend fun uploadMedia(@Part file: MultipartBody.Part): ApiEnvelope<MediaDto>

    @GET("competitions") suspend fun competitions(@Query("status") status: String? = null): ApiEnvelope<CompetitionListData>
    @GET("competitions/{id}") suspend fun competition(@Path("id") id: String): ApiEnvelope<CompetitionDetailData>
    @POST("competitions/{id}/join") suspend fun joinCompetition(@Path("id") id: String): ApiEnvelope<JoinedData>
    @GET("competitions/{id}/challenges") suspend fun competitionChallenges(@Path("id") id: String, @Query("limit") limit: Int = 12): ApiEnvelope<DiscoveryData>

    @GET("leaderboard")
    suspend fun leaderboard(
        @Query("type") type: String,
        @Query("categoryId") categoryId: String? = null,
        @Query("competitionId") competitionId: String? = null
    ): ApiEnvelope<LeaderboardData>

    @GET("me") suspend fun me(): ApiEnvelope<MeData>
    @PATCH("me") suspend fun updateMe(@Body body: ProfileUpdateRequest): ApiEnvelope<kotlinx.serialization.json.JsonElement>
    @DELETE("me") suspend fun deleteMe(): ApiEnvelope<kotlinx.serialization.json.JsonElement>
    @GET("users/{username}") suspend fun publicProfile(@Path("username") username: String): ApiEnvelope<PublicProfileData>
    @GET("me/history") suspend fun history(): ApiEnvelope<HistoryData>
    @GET("me/points") suspend fun points(): ApiEnvelope<PointsData>
    @GET("me/submissions") suspend fun submissions(): ApiEnvelope<SubmissionsData>
    @GET("me/awards") suspend fun awards(): ApiEnvelope<AwardsData>
    @GET("me/rank") suspend fun myRank(@Query("type") type: String, @Query("categoryId") categoryId: String? = null, @Query("competitionId") competitionId: String? = null): ApiEnvelope<MyRankDto>

    @GET("achievements") suspend fun achievements(): ApiEnvelope<AchievementsData>

    @GET("notifications") suspend fun notifications(): ApiEnvelope<NotificationsData>
    @GET("notifications/unread-count") suspend fun unreadCount(): ApiEnvelope<UnreadData>
    @POST("notifications/read-all") suspend fun readAll(): ApiEnvelope<kotlinx.serialization.json.JsonElement>
    @GET("notification-preferences") suspend fun preferences(): ApiEnvelope<NotificationPreferences>
    @PUT("notification-preferences") suspend fun updatePreferences(@Body body: PreferencesRequest): ApiEnvelope<NotificationPreferences>

    @GET("rewards") suspend fun rewards(): ApiEnvelope<RewardsData>
    @POST("reports") suspend fun report(@Body body: ReportRequest): ApiEnvelope<ReportData>
}
