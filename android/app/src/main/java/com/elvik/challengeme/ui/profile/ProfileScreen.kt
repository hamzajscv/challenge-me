package com.elvik.challengeme.ui.profile

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.elvik.challengeme.R
import com.elvik.challengeme.di.AppContainer
import com.elvik.challengeme.ui.components.*
import androidx.compose.foundation.lazy.items
import com.elvik.challengeme.ui.theme.Gold

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileScreen(container: AppContainer, onNavigate: (String) -> Unit, onSignedOut: () -> Unit) {
    val vm: ProfileViewModel = viewModel(factory = container.viewModelFactory)
    val state by vm.state.collectAsStateWithLifecycle()
    val message by vm.message.collectAsStateWithLifecycle()
    var editing by remember { mutableStateOf(false) }
    var displayName by remember { mutableStateOf("") }
    var bio by remember { mutableStateOf("") }
    var country by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { vm.load() }
    LaunchedEffect(state.data?.user) { state.data?.user?.let { displayName = it.displayName; bio = it.bio; country = it.country } }

    Scaffold(topBar = {
        AppTopBar(stringResource(R.string.nav_profile), actions = {
            IconButton(onClick = { onNavigate("settings") }) { Icon(Icons.Default.Settings, "Settings") }
        })
    }) { padding ->
        if (state.loading) LoadingBox()
        else if (state.error != null) ErrorBox(state.error!!) { vm.load() }
        else {
            LazyColumn(Modifier.padding(padding).fillMaxSize()) {
                item {
                    Column(Modifier.padding(20.dp)) {
                        Text(state.data?.user?.displayName ?: "", style = MaterialTheme.typography.headlineMedium)
                        Text("@${state.data?.user?.username ?: ""}", color = Gold)
                        Text(stringResource(R.string.joined_date, state.data?.user?.createdAt?.take(10) ?: ""), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
                item {
                    Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StatCard(stringResource(R.string.total_points), "${state.data?.stats?.totalPoints ?: 0}", Modifier.weight(1f))
                        StatCard(stringResource(R.string.challenges), "${state.data?.stats?.completedChallenges ?: 0}", Modifier.weight(1f))
                        StatCard(stringResource(R.string.achievements), "${state.data?.stats?.achievements ?: 0}", Modifier.weight(1f))
                    }
                }
                item { message?.let { Text(it, Modifier.padding(16.dp), color = Gold) } }
                item { SectionTitle(stringResource(R.string.achievements)) }
                items(state.data?.achievements?.take(6) ?: emptyList()) { ListRow(it.name, if (it.unlocked) "+${it.rewardPoints} pts" else stringResource(R.string.unlock_requirement)) }
                item { SectionTitle(stringResource(R.string.points)) }
                items(state.data?.points?.take(8) ?: emptyList()) { ListRow(it.reason, "${if (it.amount > 0) "+" else ""}${it.amount}") }
                item { SectionTitle(stringResource(R.string.submissions)) }
                items(state.data?.submissions?.take(6) ?: emptyList()) { ListRow(it.title, it.status) }
                item { SectionTitle(stringResource(R.string.rewards)) }
                items(state.data?.awards ?: emptyList()) { award ->
                    ListRow("#${award.position} · ${award.amountMinor / 100}", if (award.isPaid) stringResource(R.string.paid) else stringResource(R.string.not_paid))
                }
                item {
                    Column(Modifier.padding(16.dp)) {
                        listOf("rewards" to R.string.rewards, "notifications" to R.string.notifications, "achievements" to R.string.achievements, "history" to R.string.history, "settings" to R.string.settings, "help" to R.string.help, "legal" to R.string.legal).forEach { (route, label) ->
                            TextButton(onClick = { onNavigate(route) }, Modifier.fillMaxWidth()) { Text(stringResource(label)) }
                        }
                        if (state.data?.user?.role == "admin") TextButton(onClick = { onNavigate("admin") }, Modifier.fillMaxWidth()) { Text(stringResource(R.string.admin_console)) }
                        HorizontalDivider(Modifier.padding(vertical = 12.dp))
                        TextButton(onClick = { editing = true }, Modifier.fillMaxWidth()) { Text("Edit profile") }
                        TextButton(onClick = { vm.logout(onSignedOut) }, Modifier.fillMaxWidth()) { Text(stringResource(R.string.logout)) }
                        TextButton(onClick = { vm.deleteAccount(onSignedOut) }, Modifier.fillMaxWidth()) { Text(stringResource(R.string.delete_account), color = MaterialTheme.colorScheme.error) }
                    }
                }
                item { BrandFooter() }
            }
        }
    }

    if (editing) {
        AlertDialog(
            onDismissRequest = { editing = false },
            title = { Text("Edit profile") },
            text = {
                Column {
                    OutlinedTextField(displayName, { displayName = it }, label = { Text(stringResource(R.string.display_name)) })
                    OutlinedTextField(bio, { bio = it }, label = { Text(stringResource(R.string.description)) })
                    OutlinedTextField(country, { country = it }, label = { Text("Country") })
                }
            },
            confirmButton = { TextButton(onClick = {
                vm.updateProfile(displayName, bio, country, state.data?.user?.locale ?: "en")
                editing = false
            }) { Text("Save") } },
            dismissButton = { TextButton(onClick = { editing = false }) { Text("Cancel") } }
        )
    }
}
