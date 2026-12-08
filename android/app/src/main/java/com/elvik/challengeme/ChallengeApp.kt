package com.elvik.challengeme

import android.app.Application
import com.elvik.challengeme.di.AppContainer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch

class ChallengeApp : Application() {
    lateinit var container: AppContainer
        private set

    /** Flips to true once secure token loading finished off the main thread. */
    val ready = MutableStateFlow(false)

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
        // Never block the main thread in Application.onCreate (avoids ANR dialogs on slow devices).
        scope.launch {
            runCatching { container.initialize() }
            ready.value = true
        }
    }
}
