package com.elvik.challengeme.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.SubcomposeAsyncImage
import com.elvik.challengeme.R
import com.elvik.challengeme.domain.model.Challenge
import com.elvik.challengeme.ui.theme.Gold
import com.elvik.challengeme.ui.theme.MutedDark

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AppTopBar(title: String, onBack: (() -> Unit)? = null, actions: @Composable RowScope.() -> Unit = {}) {
    TopAppBar(
        // Status-bar inset is applied once by the root layout (below the top ad banner);
        // keeping it here too would double-pad every screen.
        windowInsets = WindowInsets(0.dp),
        title = { Text(title, fontWeight = FontWeight.Bold) },
        navigationIcon = {
            if (onBack != null) {
                IconButton(onClick = onBack) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                }
            }
        },
        actions = actions,
        colors = TopAppBarDefaults.topAppBarColors(
            containerColor = MaterialTheme.colorScheme.background,
            titleContentColor = MaterialTheme.colorScheme.onBackground
        )
    )
}

@Composable
fun SectionTitle(title: String, action: String? = null, onAction: (() -> Unit)? = null) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(title, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.onBackground)
        if (action != null && onAction != null) {
            Text(action, color = Gold, style = MaterialTheme.typography.labelLarge, modifier = Modifier.clickable(onClick = onAction))
        }
    }
}

@Composable
fun ChallengeCard(challenge: Challenge, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp).clickable(onClick = onClick),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        shape = RoundedCornerShape(18.dp),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        ChallengeCover(
            challenge = challenge,
            modifier = Modifier.fillMaxWidth().height(120.dp),
            shape = RoundedCornerShape(topStart = 18.dp, topEnd = 18.dp)
        )
        Column(Modifier.padding(16.dp)) {
            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text(categoryLabel(challenge.categoryId), color = Gold, style = MaterialTheme.typography.labelMedium)
                Text(stringResource(R.string.points_available, challenge.basePoints), color = Gold, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(8.dp))
            Text(challenge.title, style = MaterialTheme.typography.titleMedium, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(6.dp))
            Text(challenge.description, style = MaterialTheme.typography.bodyMedium, color = MutedDark, maxLines = 2, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Chip("${stringResource(R.string.difficulty)} ${challenge.difficulty}/5")
                Chip(challenge.submissionType)
                if (challenge.expiresAt != null) Chip(stringResource(R.string.deadline))
            }
        }
    }
}

/**
 * Challenge artwork: the remote cover when available, otherwise a category-themed
 * gradient placeholder. Keeps the same footprint while an image loads or fails.
 */
@Composable
fun ChallengeCover(challenge: Challenge, modifier: Modifier = Modifier, shape: Shape = RectangleShape) {
    val cover = challenge.coverImageUrl
    if (cover.isNullOrBlank()) {
        Box(modifier.clip(shape)) { CategoryCoverFallback(challenge.categoryId) }
    } else {
        SubcomposeAsyncImage(
            model = cover,
            contentDescription = challenge.title,
            contentScale = ContentScale.Crop,
            modifier = modifier.clip(shape),
            loading = { CategoryCoverFallback(challenge.categoryId) },
            error = { CategoryCoverFallback(challenge.categoryId) }
        )
    }
}

@Composable
private fun CategoryCoverFallback(categoryId: String) {
    val colors = MaterialTheme.colorScheme
    Box(
        Modifier.fillMaxSize().background(Brush.linearGradient(listOf(colors.primaryContainer, colors.background))),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = categoryIcon(categoryId),
            contentDescription = null,
            tint = colors.onPrimaryContainer.copy(alpha = 0.9f),
            modifier = Modifier.size(54.dp)
        )
        Text(
            categoryLabel(categoryId),
            color = colors.onPrimaryContainer,
            style = MaterialTheme.typography.labelLarge,
            fontWeight = FontWeight.SemiBold,
            textAlign = TextAlign.Center,
            modifier = Modifier.align(Alignment.BottomCenter).padding(start = 12.dp, end = 12.dp, bottom = 10.dp)
        )
    }
}

/** Human-readable category name from the API slug (e.g. "general-knowledge" -> "General Knowledge"). */
fun categoryLabel(categoryId: String): String =
    categoryId.replace('-', ' ').replace('_', ' ').trim()
        .split(' ').filter { it.isNotBlank() }
        .joinToString(" ") { word -> word.replaceFirstChar { it.uppercase() } }

/** Best-effort category glyph for the placeholder cover. */
private fun categoryIcon(categoryId: String): ImageVector {
    val id = categoryId.lowercase()
    return when {
        id.contains("knowledge") || id.contains("quiz") || id.contains("trivia") || id.contains("educ") -> Icons.Filled.Lightbulb
        id.contains("creativ") || id.contains("art") || id.contains("design") -> Icons.Filled.Palette
        id.contains("tech") || id.contains("code") || id.contains("dev") || id.contains("program") -> Icons.Filled.Code
        id.contains("sport") || id.contains("fit") || id.contains("health") -> Icons.Filled.FitnessCenter
        id.contains("business") || id.contains("finance") || id.contains("market") -> Icons.Filled.BusinessCenter
        id.contains("lang") || id.contains("word") -> Icons.Filled.Translate
        id.contains("math") || id.contains("logic") || id.contains("puzzle") -> Icons.Filled.Calculate
        id.contains("science") || id.contains("nature") -> Icons.Filled.Science
        id.contains("histor") || id.contains("culture") -> Icons.Filled.HistoryEdu
        id.contains("music") || id.contains("sound") -> Icons.Filled.MusicNote
        id.contains("food") || id.contains("cook") -> Icons.Filled.Restaurant
        id.contains("game") || id.contains("gaming") -> Icons.Filled.SportsEsports
        id.contains("photo") || id.contains("camera") -> Icons.Filled.PhotoCamera
        id.contains("movie") || id.contains("film") -> Icons.Filled.Movie
        id.contains("psych") || id.contains("mind") -> Icons.Filled.Psychology
        id.contains("social") || id.contains("world") -> Icons.Filled.Public
        id.contains("book") || id.contains("writ") -> Icons.AutoMirrored.Filled.MenuBook
        else -> Icons.Filled.Extension
    }
}

@Composable
fun Chip(text: String) {
    Box(
        Modifier.clip(RoundedCornerShape(50)).border(1.dp, Gold.copy(alpha = 0.4f)).padding(horizontal = 10.dp, vertical = 4.dp)
    ) {
        Text(text, style = MaterialTheme.typography.labelSmall, color = Gold)
    }
}

@Composable
fun StatCard(label: String, value: String, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier,
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
        shape = RoundedCornerShape(16.dp)
    ) {
        Column(Modifier.padding(14.dp)) {
            Text(value, style = MaterialTheme.typography.headlineSmall, color = Gold, fontWeight = FontWeight.Bold)
            Text(label, style = MaterialTheme.typography.labelMedium, color = MutedDark)
        }
    }
}

@Composable
fun LoadingBox() {
    Box(Modifier.fillMaxSize().padding(48.dp), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(color = Gold)
    }
}

/** Maps raw transport/server failures to localized, actionable copy. Never leaks exception text. */
@Composable
fun localizedErrorText(raw: String?): String {
    if (raw.isNullOrBlank()) return stringResource(R.string.error_generic)
    val m = raw.lowercase()
    return when {
        raw == "NETWORK_ERROR" || m.contains("cleartext") || m.contains("failed to connect") ||
            m.contains("unable to resolve") || m.contains("connectexception") || m.contains("timed out") ||
            m.contains("network") && m.contains("unreachable") ->
            stringResource(R.string.error_network_unreachable)
        m.startsWith("server_error") || m.startsWith("http_5") ->
            stringResource(R.string.error_server_unexpected)
        else -> raw
    }
}

@Composable
fun ErrorBox(message: String, onRetry: (() -> Unit)? = null) {
    Column(
        Modifier.fillMaxWidth().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(localizedErrorText(message), color = MaterialTheme.colorScheme.error)
        if (onRetry != null) Button(onClick = onRetry) { Text(stringResource(R.string.retry)) }
    }
}

@Composable
fun EmptyBox(message: String) {
    Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
        Text(message, color = MutedDark)
    }
}

@Composable
fun OfflineBanner() {
    Card(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer)
    ) {
        Text(
            stringResource(R.string.offline_banner),
            modifier = Modifier.padding(12.dp),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onErrorContainer
        )
    }
}

@Composable
fun BrandFooter() {
    Text(
        stringResource(R.string.product_by),
        modifier = Modifier.fillMaxWidth().padding(24.dp),
        color = MutedDark,
        style = MaterialTheme.typography.labelSmall
    )
}

@Composable
fun GoldButton(text: String, onClick: () -> Unit, enabled: Boolean = true, modifier: Modifier = Modifier) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp),
        // Primary actions use the Electric Purple brand accent; gold is reserved for rewards.
        colors = ButtonDefaults.buttonColors(
            containerColor = MaterialTheme.colorScheme.primary,
            contentColor = MaterialTheme.colorScheme.onPrimary
        ),
        shape = RoundedCornerShape(14.dp)
    ) { Text(text, fontWeight = FontWeight.Bold) }
}

@Composable
fun ListRow(title: String, subtitle: String, onClick: (() -> Unit)? = null) {
    Card(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
    ) {
        Row(
            Modifier.fillMaxWidth().padding(16.dp),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text(title, style = MaterialTheme.typography.titleSmall)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (onClick != null) TextButton(onClick = onClick) { Text("→") }
        }
    }
}
