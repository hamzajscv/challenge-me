package com.elvik.challengeme.ui.challenge

import android.content.Context
import android.net.Uri
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.elvik.challengeme.data.repository.ChallengeRepository
import com.elvik.challengeme.domain.model.Challenge
import com.elvik.challengeme.ui.UiState
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import java.io.File
import java.io.FileOutputStream

class ChallengeDetailViewModel(private val repository: ChallengeRepository) : ViewModel() {
    private val _state = MutableStateFlow(UiState<Challenge>(loading = true))
    val state = _state
    val answers = mutableStateMapOf<String, String>()
    val textAnswer = mutableStateOf("")
    val busy = mutableStateOf(false)
    val message = mutableStateOf<String?>(null)
    val error = mutableStateOf<String?>(null)
    val attachedMediaId = mutableStateOf<String?>(null)
    private var challengeId: String = ""

    fun load(id: String) {
        challengeId = id
        viewModelScope.launch {
            _state.value = UiState.loading()
            repository.detail(id)
                .onSuccess { _state.value = UiState.of(it) }
                .onFailure { _state.value = UiState.error(it.message ?: "Challenge unavailable") }
        }
    }

    fun open() {
        viewModelScope.launch { _state.value.data?.let { repository.openStatus(it.id, it.title) } }
    }

    fun start(competitionId: String? = null) {
        viewModelScope.launch {
            repository.start(challengeId, competitionId)
                .onFailure { error.value = it.message }
                .onSuccess { message.value = "Challenge started. Your progress is saved on the server." }
        }
    }

    fun submit(competitionId: String? = null) {
        val challenge = _state.value.data ?: return
        val kind = when (challenge.submissionType) {
            "quiz" -> "quiz"
            "image", "video", "file" -> "file"
            "structured" -> "structured"
            else -> "text"
        }
        val content = if (kind == "quiz") {
            answers.toMap()
        } else {
            mapOf("text" to textAnswer.value)
        }
        val mediaIds = attachedMediaId.value?.let { listOf(it) }
        viewModelScope.launch {
            busy.value = true
            error.value = null
            repository.submit(challengeId, kind, content, competitionId, mediaIds)
                .onSuccess {
                    message.value = when {
                        it.pointsAwarded > 0 -> "Submitted. You earned ${it.pointsAwarded} points."
                        it.status == "pending" -> "Submitted. Creative work is awaiting administrator review."
                        else -> "Submitted successfully."
                    }
                }
                .onFailure { error.value = it.message ?: "Submission failed" }
            busy.value = false
        }
    }

    fun attachFile(context: Context, uri: Uri) {
        viewModelScope.launch {
            busy.value = true
            error.value = null
            try {
                val mime = context.contentResolver.getType(uri) ?: "application/octet-stream"
                val temp = File(context.cacheDir, "upload-${System.currentTimeMillis()}")
                context.contentResolver.openInputStream(uri)?.use { input ->
                    FileOutputStream(temp).use { output -> input.copyTo(output) }
                } ?: throw IllegalStateException("Could not read file")
                repository.uploadMedia(temp.absolutePath, mime)
                    .onSuccess { attachedMediaId.value = it.id; message.value = "File uploaded. Submit the challenge to attach it." }
                    .onFailure { error.value = it.message ?: "Upload failed" }
                temp.delete()
            } catch (e: Exception) {
                error.value = e.message ?: "Upload failed"
            }
            busy.value = false
        }
    }

    fun skip() {
        viewModelScope.launch { _state.value.data?.let { repository.skip(it.id, it.title) } }
    }
}

private suspend fun ChallengeRepository.openStatus(id: String, title: String) = open(id, title)
