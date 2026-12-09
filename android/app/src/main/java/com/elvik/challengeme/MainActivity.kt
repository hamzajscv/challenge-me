package com.elvik.challengeme

import android.content.Context
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.LaunchedEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.elvik.challengeme.ui.ads.AdsManager
import com.elvik.challengeme.ui.navigation.AppNavigation
import com.elvik.challengeme.ui.theme.ChallengeMeTheme
import com.elvik.challengeme.ui.theme.Gold

class MainActivity : ComponentActivity() {
    // Applies the in-app language (Arabic by default) before any resource is resolved.
    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(com.elvik.challengeme.core.locale.LocaleManager.wrap(newBase))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        val app = application as ChallengeApp
        val container = app.container
        setContent {
            val theme by container.session.themeFlow.collectAsStateWithLifecycle(initialValue = 0)
            val ready by app.ready.collectAsStateWithLifecycle(initialValue = false)
            LaunchedEffect(Unit) {
                // UMP consent first; ads only load after consent + SDK init succeed.
                AdsManager.requestConsent(this@MainActivity)
            }
            ChallengeMeTheme(themeMode = theme) {
                if (!ready) {
                    Box(
                        Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text("CHALLENGE ME", style = MaterialTheme.typography.headlineMedium, color = Gold, fontWeight = FontWeight.Bold)
                            CircularProgressIndicator(Modifier.padding(top = 24.dp), color = Gold)
                        }
                    }
                } else {
                    AppNavigation(container)
                }
            }
        }
    }
}
