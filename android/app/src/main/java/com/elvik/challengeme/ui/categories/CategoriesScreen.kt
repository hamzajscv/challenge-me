package com.elvik.challengeme.ui.categories

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.elvik.challengeme.R
import com.elvik.challengeme.di.AppContainer
import com.elvik.challengeme.domain.model.Category
import com.elvik.challengeme.ui.components.*
import com.elvik.challengeme.ui.theme.Gold

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CategoriesScreen(container: AppContainer, onCategory: (String) -> Unit) {
    val vm: CategoriesViewModel = viewModel(factory = container.viewModelFactory)
    val state by vm.state.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { vm.load() }

    Scaffold(topBar = { AppTopBar(stringResource(R.string.nav_categories)) }) { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            if (state.loading) LoadingBox()
            else if (state.error != null) ErrorBox(state.error!!) { vm.load() }
            else LazyVerticalGrid(GridCells.Adaptive(minSize = 160.dp), Modifier.fillMaxSize(), contentPadding = PaddingValues(12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                items(state.data ?: emptyList()) { category -> CategoryTile(category) { onCategory(category.id) } }
            }
        }
    }
}

@Composable
fun CategoryTile(category: Category, onClick: () -> Unit) {
    Card(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth().height(150.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        shape = MaterialTheme.shapes.large
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.SpaceBetween) {
            Text("◆", color = Gold, style = MaterialTheme.typography.headlineMedium)
            Text(category.name, style = MaterialTheme.typography.titleMedium)
            Text("${category.challengeCount} challenges", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
