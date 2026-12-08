package com.elvik.challengeme.ui.leaderboard

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
fun LeaderboardScreen(container: AppContainer) {
    val vm: LeaderboardViewModel = viewModel(factory = container.viewModelFactory)
    val state by vm.state.collectAsStateWithLifecycle()
    val type by vm.type.collectAsStateWithLifecycle()
    val categories by vm.categories.collectAsStateWithLifecycle()
    val competitions by vm.competitions.collectAsStateWithLifecycle()
    val selectedCategory by vm.selectedCategory.collectAsStateWithLifecycle()
    val selectedCompetition by vm.selectedCompetition.collectAsStateWithLifecycle()

    LaunchedEffect(Unit) { vm.prepareOptions(); vm.load("weekly") }

    Scaffold(topBar = { AppTopBar(stringResource(R.string.nav_leaderboard)) }) { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            val tabs = listOf("weekly" to R.string.leaderboard_weekly, "monthly" to R.string.leaderboard_monthly, "allTime" to R.string.leaderboard_alltime, "category" to R.string.leaderboard_category, "competition" to R.string.leaderboard_competition)
            ScrollableTabRow(selectedTabIndex = tabs.indexOfFirst { it.first == type }.coerceAtLeast(0)) {
                tabs.forEach { (key, label) -> Tab(selected = type == key, onClick = {
                    when (key) {
                        "category" -> vm.setCategory(categories.firstOrNull()?.id)
                        "competition" -> vm.setCompetition(competitions.firstOrNull()?.id)
                        else -> vm.load(key)
                    }
                }, text = { Text(stringResource(label)) }) }
            }
            if (type == "category") {
                var expanded by remember { mutableStateOf(false) }
                Box(Modifier.padding(12.dp)) {
                    Button(onClick = { expanded = true }) { Text(categories.firstOrNull { it.id == selectedCategory }?.name ?: "Select category") }
                    DropdownMenu(expanded, onDismissRequest = { expanded = false }) {
                        categories.forEach { DropdownMenuItem(text = { Text(it.name) }, onClick = { vm.setCategory(it.id); expanded = false }) }
                    }
                }
            }
            if (type == "competition") {
                var expanded by remember { mutableStateOf(false) }
                Box(Modifier.padding(12.dp)) {
                    Button(onClick = { expanded = true }) { Text(competitions.firstOrNull { it.id == selectedCompetition }?.title ?: "Select competition") }
                    DropdownMenu(expanded, onDismissRequest = { expanded = false }) {
                        competitions.forEach { DropdownMenuItem(text = { Text(it.title) }, onClick = { vm.setCompetition(it.id); expanded = false }) }
                    }
                }
            }
            when {
                state.loading -> LoadingBox()
                state.error != null -> ErrorBox(state.error!!) { vm.load(type) }
                else -> {
                    Text(
                        if (state.data?.scope == "finalized") stringResource(R.string.finalized_results) else stringResource(R.string.live_results),
                        Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                        color = Gold, style = MaterialTheme.typography.labelMedium
                    )
                    state.data?.myRank?.let { Text("${stringResource(R.string.your_rank)}: #$it", Modifier.padding(horizontal = 16.dp), color = Gold) }
                    LazyColumn {
                        val entries = state.data?.entries ?: emptyList()
                        items(entries) { entry ->
                            ListRow("#${entry.rank}  ${entry.displayName.ifBlank { entry.username }}", "${entry.points} pts · ${entry.completions} ${stringResource(R.string.challenges)}")
                        }
                        if (entries.isEmpty()) item { EmptyBox(stringResource(R.string.empty_generic)) }
                        item { BrandFooter() }
                    }
                }
            }
        }
    }
}
