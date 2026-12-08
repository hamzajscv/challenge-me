package com.elvik.challengeme.data.local

import android.content.Context
import androidx.room.*
import com.elvik.challengeme.data.model.ChallengeDto
import com.elvik.challengeme.data.model.DiscoveryNotice

@Entity(tableName = "cached_challenges")
data class CachedChallenge(
    @PrimaryKey val id: String,
    val categoryId: String,
    val title: String,
    val payload: String,
    val cachedAt: Long = System.currentTimeMillis()
)

@Entity(tableName = "challenge_history")
data class HistoryEvent(
    @PrimaryKey(autoGenerate = true) val uid: Long = 0,
    val challengeId: String,
    val event: String,
    val title: String,
    val createdAt: String
)

@Dao
interface ChallengeDao {
    @Query("SELECT * FROM cached_challenges WHERE categoryId = :categoryId ORDER BY cachedAt DESC LIMIT :limit")
    suspend fun cachedByCategory(categoryId: String, limit: Int): List<CachedChallenge>

    @Query("SELECT * FROM cached_challenges ORDER BY cachedAt DESC LIMIT :limit")
    suspend fun cached(limit: Int): List<CachedChallenge>

    @Upsert
    suspend fun upsertAll(items: List<CachedChallenge>)

    @Query("SELECT challengeId FROM challenge_history WHERE event = 'shown'")
    suspend fun shownIds(): List<String>

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertHistory(events: List<HistoryEvent>)

    @Query("SELECT * FROM challenge_history ORDER BY uid DESC LIMIT :limit")
    suspend fun history(limit: Int): List<HistoryEvent>
}

@Database(entities = [CachedChallenge::class, HistoryEvent::class], version = 1, exportSchema = false)
abstract class AppDatabase : RoomDatabase() {
    abstract fun challengeDao(): ChallengeDao

    companion object {
        @Volatile
        private var instance: AppDatabase? = null
        fun get(context: Context): AppDatabase = instance ?: synchronized(this) {
            Room.databaseBuilder(context.applicationContext, AppDatabase::class.java, "challenge-me.db")
                .build().also { instance = it }
        }
    }
}
