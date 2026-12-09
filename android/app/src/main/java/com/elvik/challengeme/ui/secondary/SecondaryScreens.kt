package com.elvik.challengeme.ui.secondary

import android.app.Activity
import android.content.Intent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.elvik.challengeme.BuildConfig
import com.elvik.challengeme.R
import com.elvik.challengeme.core.locale.LocaleManager
import com.elvik.challengeme.di.AppContainer
import com.elvik.challengeme.ui.components.*
import com.elvik.challengeme.ui.profile.ProfileViewModel
import com.elvik.challengeme.ui.theme.Gold

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RewardsScreen(vm: SecondaryViewModel, onBack: () -> Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { vm.load() }
    Scaffold(topBar = { AppTopBar(stringResource(R.string.rewards), onBack) }) { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            Text(stringResource(R.string.prize_notice), Modifier.padding(16.dp), style = MaterialTheme.typography.bodySmall, color = Gold)
            if (state.loading) LoadingBox()
            else {
                LazyColumn {
                    items(state.data?.rewards ?: emptyList()) { reward ->
                        Card(Modifier.fillMaxWidth().padding(16.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                            Column(Modifier.padding(16.dp)) {
                                Text(reward.title, style = MaterialTheme.typography.titleMedium)
                                Text("${stringResource(R.string.prize_pool)}: ${reward.totalBudgetMinor / 100} ${reward.currency}", color = Gold)
                                Text("Status: ${reward.status}")
                                reward.awards.forEach {
                                    ListRow("#${it.position} · ${it.amountMinor / 100} ${reward.currency}", if (it.isPaid) stringResource(R.string.paid) else stringResource(R.string.not_paid))
                                }
                            }
                        }
                    }
                    if (state.data?.rewards.isNullOrEmpty()) item { EmptyBox(stringResource(R.string.empty_generic)) }
                    item { BrandFooter() }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NotificationsScreen(vm: SecondaryViewModel, onBack: () -> Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { vm.load() }
    Scaffold(topBar = {
        AppTopBar(stringResource(R.string.notifications), onBack, actions = {
            TextButton(onClick = { vm.markAllRead() }) { Text(stringResource(R.string.mark_all_read), color = Gold) }
        })
    }) { padding ->
        if (state.loading) LoadingBox()
        else LazyColumn(Modifier.padding(padding).fillMaxSize()) {
            items(state.data?.notifications ?: emptyList()) { notification ->
                Card(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                    Column(Modifier.padding(16.dp)) {
                        Text(notification.title, fontWeight = FontWeight.Bold)
                        Text(notification.body, style = MaterialTheme.typography.bodyMedium)
                        Text(notification.createdAt.take(16), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            if (state.data?.notifications.isNullOrEmpty()) item { EmptyBox(stringResource(R.string.empty_generic)) }
            item { BrandFooter() }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HistoryScreen(vm: SecondaryViewModel, onBack: () -> Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { vm.load() }
    Scaffold(topBar = { AppTopBar(stringResource(R.string.history), onBack) }) { padding ->
        if (state.loading) LoadingBox()
        else LazyColumn(Modifier.padding(padding).fillMaxSize()) {
            items(state.data?.history ?: emptyList()) { event ->
                ListRow(event.title.ifBlank { event.challengeId.take(8) }, "${event.event} · ${event.createdAt.take(16)}")
            }
            if (state.data?.history.isNullOrEmpty()) item { EmptyBox(stringResource(R.string.empty_generic)) }
            item { BrandFooter() }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AchievementsScreen(container: AppContainer, onBack: () -> Unit) {
    val vm: ProfileViewModel = viewModel(factory = container.viewModelFactory)
    val state by vm.state.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { vm.load() }
    Scaffold(topBar = { AppTopBar(stringResource(R.string.achievements), onBack) }) { padding ->
        if (state.loading) LoadingBox()
        else LazyColumn(Modifier.padding(padding).fillMaxSize()) {
            items(state.data?.achievements ?: emptyList()) { a ->
                ListRow(a.name, "${if (a.unlocked) "✓" else "○"} · +${a.rewardPoints} pts · ${a.description}")
            }
            item { BrandFooter() }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsScreen(container: AppContainer, onBack: () -> Unit) {
    val vm: SettingsViewModel = viewModel(factory = container.viewModelFactory)
    val theme by vm.themeMode.collectAsStateWithLifecycle(initialValue = 0)
    val context = LocalContext.current
    Scaffold(topBar = { AppTopBar(stringResource(R.string.settings), onBack) }) { padding ->
        Column(Modifier.padding(padding).fillMaxSize().padding(16.dp)) {
            Text(stringResource(R.string.theme), style = MaterialTheme.typography.titleMedium)
            listOf(0 to R.string.system_default, 1 to R.string.dark, 2 to R.string.light).forEach { (mode, label) ->
                Row(Modifier.fillMaxWidth()) {
                    RadioButton(selected = theme == mode, onClick = { vm.setTheme(mode) })
                    Text(stringResource(label), Modifier.padding(top = 10.dp))
                }
            }
            HorizontalDivider(Modifier.padding(vertical = 12.dp))
            Text(stringResource(R.string.language), style = MaterialTheme.typography.titleMedium)
            LanguageSelector()
            HorizontalDivider(Modifier.padding(vertical = 12.dp))
            Button(onClick = {
                val url = BuildConfig.API_BASE_URL.removeSuffix("api/v1") + "admin"
                context.startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url)))
            }) { Text(stringResource(R.string.admin_console)) }
            BrandFooter()
        }
    }
}

/** Language names are shown natively (a common convention for language pickers). */
@Composable
fun LanguageSelector() {
    val context = LocalContext.current
    var selected by remember { mutableStateOf(LocaleManager.current(context)) }
    val options = listOf(
        LocaleManager.ARABIC to "العربية",
        LocaleManager.ENGLISH to "English",
        LocaleManager.FRENCH to "Français"
    )
    Row(
        Modifier.fillMaxWidth().padding(vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        options.forEach { (tag, label) ->
            FilterChip(
                selected = selected == tag,
                onClick = {
                    if (selected != tag) {
                        selected = tag
                        LocaleManager.set(context, tag)
                        (context as? Activity)?.recreate()
                    }
                },
                label = { Text(label) }
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun InfoScreen(title: String, body: Int, onBack: () -> Unit) {
    Scaffold(topBar = { AppTopBar(title, onBack) }) { padding ->
        Column(Modifier.padding(padding).fillMaxSize().padding(20.dp)) {
            Text(stringResource(body), style = MaterialTheme.typography.bodyLarge)
            BrandFooter()
        }
    }
}
