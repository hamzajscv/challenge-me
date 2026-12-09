package com.elvik.challengeme.ui.compete

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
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
import com.elvik.challengeme.ui.theme.Gold

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CompeteScreen(container: AppContainer, onChallenge: (String) -> Unit) {
    val vm: CompeteViewModel = viewModel(factory = container.viewModelFactory)
    val state by vm.state.collectAsStateWithLifecycle()
    val message by vm.message.collectAsStateWithLifecycle()
    val joining by vm.joining.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { vm.load() }
    LaunchedEffect(message) { /* shown inline below */ }

    Scaffold(topBar = { AppTopBar(stringResource(R.string.nav_compete)) }) { padding ->
        if (state.loading) LoadingBox()
        else if (state.error != null) ErrorBox(state.error!!) { vm.load() }
        else {
            Column(Modifier.padding(padding).fillMaxSize()) {
                message?.let { Text(it, Modifier.padding(16.dp), color = Gold) }
                Row(Modifier.horizontalScroll(rememberScrollState()).padding(12.dp)) {
                    (state.data?.competitions ?: emptyList()).forEach { comp ->
                        FilterChip(
                            selected = comp.id == state.data?.selected?.id,
                            onClick = { vm.select(comp) },
                            label = { Text(comp.title) },
                            modifier = Modifier.padding(end = 8.dp)
                        )
                    }
                }
                state.data?.selected?.let { comp ->
                    Card(Modifier.fillMaxWidth().padding(16.dp), colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)) {
                        Column(Modifier.padding(16.dp)) {
                            Text(comp.title, style = MaterialTheme.typography.titleLarge)
                            Text(comp.description, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Spacer(Modifier.height(6.dp))
                            Text("${stringResource(R.string.starts)}: ${comp.startsAt.take(10)}   ${stringResource(R.string.ends)}: ${comp.endsAt.take(10)}", style = MaterialTheme.typography.bodySmall)
                            Text(stringResource(R.string.server_time_notice), style = MaterialTheme.typography.bodySmall, color = Gold)
                            Spacer(Modifier.height(10.dp))
                            if (comp.status == "active") {
                                if (state.data?.joined == true) {
                                    Text(stringResource(R.string.joined), color = Gold, style = MaterialTheme.typography.titleSmall)
                                } else {
                                    GoldButton(stringResource(R.string.join_competition), { vm.join() }, enabled = !joining)
                                }
                            }
                        }
                    }
                }
                SectionTitle(stringResource(R.string.challenges))
                (state.data?.challenges ?: emptyList()).take(6).forEach { ChallengeCard(it, { onChallenge(it.id) }) }
                SectionTitle(stringResource(R.string.leaderboard_competition))
                val entries = state.data?.leaderboard?.entries ?: emptyList()
                if (entries.isEmpty()) EmptyBox(stringResource(R.string.empty_generic))
                else entries.take(10).forEach { entry ->
                    ListRow("#${entry.rank}  ${entry.displayName.ifBlank { entry.username }}", "${entry.points} pts · ${entry.completions} challenges")
                }
            }
        }
    }
}
