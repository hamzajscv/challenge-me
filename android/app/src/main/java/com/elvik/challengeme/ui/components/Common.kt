package com.elvik.challengeme.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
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
        Box(
            Modifier.fillMaxWidth()
                .height(4.dp)
                .background(Brush.horizontalGradient(listOf(Gold, Color.Transparent)))
        )
        Column(Modifier.padding(16.dp)) {
            Row(horizontalArrangement = Arrangement.SpaceBetween, modifier = Modifier.fillMaxWidth()) {
                Text(challenge.categoryId.replace('-', ' '), color = Gold, style = MaterialTheme.typography.labelMedium)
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
