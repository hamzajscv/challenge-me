package com.elvik.challengeme.ui.home

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.elvik.challengeme.R
import com.elvik.challengeme.di.AppContainer
import com.elvik.challengeme.domain.model.Challenge
import com.elvik.challengeme.ui.components.*
import com.elvik.challengeme.ui.theme.Gold

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    container: AppContainer,
    onChallenge: (String) -> Unit,
    onNavigate: (String) -> Unit,
    categoryId: String? = null
) {
    val vm: HomeViewModel = viewModel(factory = container.viewModelFactory)
    val state by vm.state.collectAsStateWithLifecycle()
    val user by vm.user.collectAsStateWithLifecycle(initialValue = null)
    LaunchedEffect(categoryId) { vm.load(categoryId) }

    Scaffold(
        topBar = {
            AppTopBar(
                title = stringResource(R.string.nav_home),
                actions = {
                    IconButton(onClick = { onNavigate("notifications") }) { Icon(Icons.Default.Notifications, "Notifications") }
                    IconButton(onClick = { onNavigate("rewards") }) { Icon(Icons.Default.EmojiEvents, "Rewards") }
                }
            )
        }
    ) { padding ->
        LazyColumn(Modifier.padding(padding).fillMaxSize()) {
            item {
                Column(Modifier.padding(horizontal = 20.dp, vertical = 12.dp)) {
                    Text(stringResource(R.string.greeting_hello, user?.displayName ?: "Challenger"), style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
                    Text(stringResource(R.string.product_by), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
                }
            }
            item {
                Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatCard(stringResource(R.string.points), "${state.data?.stats?.totalPoints ?: 0}", Modifier.weight(1f))
                    StatCard(stringResource(R.string.rank), state.data?.rank?.let { "#$it" } ?: "—", Modifier.weight(1f))
                    StatCard(stringResource(R.string.challenges), "${state.data?.stats?.completedChallenges ?: 0}", Modifier.weight(1f))
                }
            }
            state.notice?.let { item { OfflineBanner(); Text(it, Modifier.padding(horizontal = 20.dp, vertical = 8.dp), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall) } }
            if (state.offline) item { OfflineBanner() }
            if (state.loading) {
                item { LoadingBox() }
            } else if (state.error != null) {
                item { ErrorBox(state.error ?: stringResource(R.string.error_generic)) { vm.load() } }
            } else {
                val list = state.data?.challenges ?: emptyList()
                if (list.isEmpty()) {
                    item { EmptyBox(stringResource(R.string.no_unique_challenge)) }
                } else {
                    item {
                        SectionTitle(stringResource(R.string.featured_challenge), stringResource(R.string.view_all)) { onNavigate("categories") }
                        ChallengeCard(list.first(), { onChallenge(list.first().id) })
                    }
                    item { SectionTitle(stringResource(R.string.new_challenges)) }
                    items(list.drop(1).take(6)) { ChallengeCard(it, { onChallenge(it.id) }) }
                    item { SectionTitle(stringResource(R.string.daily_challenges)) }
                    items(list.filter { it.submissionType == "quiz" }.take(3)) { ChallengeCard(it, { onChallenge(it.id) }) }
                    item { SectionTitle(stringResource(R.string.recommended)) }
                    items(list.sortedByDescending { it.basePoints }.take(4)) { ChallengeCard(it, { onChallenge(it.id) }) }
                    item { SectionTitle(stringResource(R.string.active_competitions)) }
                    items(state.data?.competitions?.filter { it.status == "active" }?.take(3) ?: emptyList()) { comp ->
                        Card(
                            Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
                        ) {
                            Column(Modifier.padding(16.dp)) {
                                Text(comp.title, style = MaterialTheme.typography.titleMedium)
                                Text(comp.kind, color = Gold, style = MaterialTheme.typography.labelMedium)
                            }
                        }
                    }
                    item { SectionTitle(stringResource(R.string.recent_achievements)) }
                    items(state.data?.achievements ?: emptyList()) { achievement ->
                        ListRow(achievement.name, "+" + achievement.rewardPoints + " pts")
                    }
                    item { SectionTitle(stringResource(R.string.recent_categories)) }
                    items(state.data?.categories?.take(4) ?: emptyList()) { category ->
                        ListRow(category.name, "${category.challengeCount} challenges") { onNavigate("categories") }
                    }
                }
            }
            item { BrandFooter() }
        }
    }
}

