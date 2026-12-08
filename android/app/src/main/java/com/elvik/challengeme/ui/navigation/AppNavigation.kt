package com.elvik.challengeme.ui.navigation

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.elvik.challengeme.R
import com.elvik.challengeme.di.AppContainer
import com.elvik.challengeme.ui.auth.AuthScreen
import com.elvik.challengeme.ui.categories.CategoriesScreen
import com.elvik.challengeme.ui.challenge.ChallengeDetailScreen
import com.elvik.challengeme.ui.compete.CompeteScreen
import com.elvik.challengeme.ui.home.HomeScreen
import com.elvik.challengeme.ui.leaderboard.LeaderboardScreen
import com.elvik.challengeme.ui.profile.ProfileScreen
import com.elvik.challengeme.ui.secondary.*
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.elvik.challengeme.ui.ads.TopBannerAd

@Composable
fun AppNavigation(container: AppContainer) {
    val user by container.auth.currentUser.collectAsStateWithLifecycle(initialValue = null)
    if (user == null) {
        AuthScreen(container, onAuthenticated = {})
        return
    }

    val navController = rememberNavController()
    val secondary: SecondaryViewModel = viewModel(factory = container.viewModelFactory)
    val backStack by navController.currentBackStackEntryAsState()
    val current = backStack?.destination
    val mainRoutes = setOf("home", "categories", "compete", "leaderboard", "profile")
    val showBottomBar = mainRoutes.any { route -> current?.hierarchy?.any { it.route == route } == true }
    // Persistent TOP banner on main screens only — never on auth (handled above by the
    // early return) and never on the challenge submission flow.
    val bannerRoutes = setOf(
        "home", "categories", "compete", "leaderboard", "profile",
        "challenges/{categoryId}", "rewards", "notifications", "history",
        "achievements", "settings", "help", "legal"
    )
    val showBanner = current?.route in bannerRoutes

    Scaffold(
        contentWindowInsets = WindowInsets(0.dp),
        bottomBar = {
            if (showBottomBar) {
                NavigationBar {
                    val items = listOf(
                        Triple("home", Icons.Default.Home, R.string.nav_home),
                        Triple("categories", Icons.Default.GridView, R.string.nav_categories),
                        Triple("compete", Icons.Default.EmojiEvents, R.string.nav_compete),
                        Triple("leaderboard", Icons.Default.Leaderboard, R.string.nav_leaderboard),
                        Triple("profile", Icons.Default.Person, R.string.nav_profile)
                    )
                    items.forEach { (route, icon, label) ->
                        NavigationBarItem(
                            selected = current?.hierarchy?.any { it.route == route } == true,
                            onClick = { navController.navigate(route) { popUpTo(navController.graph.findStartDestination().id) { saveState = true }; launchSingleTop = true; restoreState = true } },
                            icon = { Icon(icon, contentDescription = stringResource(label)) },
                            label = {
                                Text(
                                    stringResource(label),
                                    maxLines = 1,
                                    softWrap = false,
                                    overflow = TextOverflow.Ellipsis,
                                    style = MaterialTheme.typography.labelSmall
                                )
                            }
                        )
                    }
                }
            }
        }
    ) { padding ->
      Column(
        Modifier
            .padding(padding)
            .fillMaxSize()
            .windowInsetsPadding(WindowInsets.statusBars)
      ) {
        if (showBanner) TopBannerAd()
        NavHost(navController, startDestination = "home", Modifier.fillMaxSize()) {
            composable("home") {
                HomeScreen(container, { id -> navController.navigate("challenge/$id") }, { route -> navController.navigate(route) })
            }
            composable("challenges/{categoryId}") { entry ->
                HomeScreen(container, { id -> navController.navigate("challenge/$id") }, { route -> navController.navigate(route) }, entry.arguments?.getString("categoryId"))
            }
            composable("categories") {
                CategoriesScreen(container) { id -> navController.navigate("challenges/$id") }
            }
            composable("compete") {
                CompeteScreen(container) { id -> navController.navigate("challenge/$id") }
            }
            composable("leaderboard") { LeaderboardScreen(container) }
            composable("profile") {
                ProfileScreen(container, { route -> navController.navigate(route) }, {})
            }
            composable("challenge/{id}") { entry ->
                ChallengeDetailScreen(container, entry.arguments?.getString("id") ?: "", { navController.popBackStack() }, {})
            }
            composable("rewards") { RewardsScreen(secondary) { navController.popBackStack() } }
            composable("notifications") { NotificationsScreen(secondary) { navController.popBackStack() } }
            composable("history") { HistoryScreen(secondary) { navController.popBackStack() } }
            composable("achievements") { AchievementsScreen(container) { navController.popBackStack() } }
            composable("settings") { SettingsScreen(container) { navController.popBackStack() } }
            composable("help") { InfoScreen(stringResource(R.string.help), R.string.help_text) { navController.popBackStack() } }
            composable("legal") { InfoScreen(stringResource(R.string.legal), R.string.legal_text) { navController.popBackStack() } }
        }
      }
    }
}
