package com.elvik.challengeme

import com.elvik.challengeme.data.toDomain
import com.elvik.challengeme.data.model.*
import com.elvik.challengeme.ui.UiState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MappingTest {
    @Test
    fun challengeDtoMapsToDomainWithoutServerAnswerKeys() {
        val dto = ChallengeDto(
            id = "c1", categoryId = "knowledge", title = "Quiz",
            description = "desc", instructions = "instructions", difficulty = 2,
            basePoints = 50, submissionType = "quiz", status = "new"
        )
        val domain = dto.toDomain()
        assertEquals("c1", domain.id)
        assertEquals(50, domain.basePoints)
        assertTrue(domain.questions.isEmpty())
    }

    @Test
    fun rewardDtoMapsPaidStatusHonestly() {
        val dto = RewardCompetitionDto(
            id = "r1", title = "Weekly prizes", totalBudgetMinor = 10000, status = "approved",
            awards = listOf(RewardAwardDto(id = "a1", position = 1, amountMinor = 7000, status = "approved", isPaid = false))
        )
        val domain = dto.toDomain()
        assertEquals(10000, domain.totalBudgetMinor)
        assertEquals(1, domain.awards.size)
        assertFalse(domain.awards.first().isPaid)
    }

    @Test
    fun uiStateHelpers() {
        assertTrue(UiState.loading<Int>().loading)
        assertEquals(5, UiState.of(5).data)
        assertEquals("err", UiState.error<String>("err").error)
    }
}
