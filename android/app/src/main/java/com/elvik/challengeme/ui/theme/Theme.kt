package com.elvik.challengeme.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight

// CHALLENGE ME design system: Midnight Navy surfaces, Electric Purple primary,
// Neon Cyan secondary, Premium Gold reserved for rewards and achievements.
val AccentPurple = Color(0xFF7657FF)
val AccentCyan = Color(0xFF27D7D0)
val Gold = Color(0xFFF5C451)
val GoldLight = Color(0xFFFFD98A)
val BackgroundDark = Color(0xFF0B1020)
val SurfaceDark = Color(0xFF172238)
val SurfaceElevated = Color(0xFF1D2B45)
val TextDark = Color(0xFFF5F7FF)
val MutedDark = Color(0xFFA8B2C7)

val DarkColors = darkColorScheme(
    primary = AccentPurple,
    onPrimary = Color.White,
    primaryContainer = Color(0xFF2A2350),
    onPrimaryContainer = Color(0xFFDCD4FF),
    secondary = AccentCyan,
    onSecondary = Color(0xFF04201F),
    secondaryContainer = Color(0xFF0F3B3A),
    onSecondaryContainer = Color(0xFFBDF5F1),
    tertiary = Gold,
    onTertiary = Color(0xFF241B04),
    background = BackgroundDark,
    onBackground = TextDark,
    surface = SurfaceDark,
    onSurface = TextDark,
    surfaceVariant = SurfaceElevated,
    onSurfaceVariant = MutedDark,
    error = Color(0xFFFF6B6B),
    onError = Color(0xFF2A0505),
    outline = Color(0xFF2F3E5C)
)

val LightColors = lightColorScheme(
    primary = AccentPurple,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFE7E1FF),
    onPrimaryContainer = Color(0xFF1D1740),
    secondary = Color(0xFF008C8E),
    onSecondary = Color.White,
    tertiary = Color(0xFF8A6A00),
    background = Color(0xFFF7F8FC),
    onBackground = Color(0xFF101426),
    surface = Color.White,
    onSurface = Color(0xFF101426),
    surfaceVariant = Color(0xFFEDF0F7),
    onSurfaceVariant = Color(0xFF4C5670),
    error = Color(0xFFB3261E)
)

@Composable
fun ChallengeMeTheme(themeMode: Int = 0, content: @Composable () -> Unit) {
    // The premium competition identity is dark by default; users can still pick light.
    val dark = when (themeMode) {
        1 -> true
        2 -> false
        else -> true
    }
    MaterialTheme(
        colorScheme = if (dark) DarkColors else LightColors,
        typography = Typography(
            headlineLarge = Typography().headlineLarge.copy(fontWeight = FontWeight.Bold),
            headlineMedium = Typography().headlineMedium.copy(fontWeight = FontWeight.Bold),
            titleLarge = Typography().titleLarge.copy(fontWeight = FontWeight.SemiBold),
            titleMedium = Typography().titleMedium.copy(fontWeight = FontWeight.SemiBold)
        ),
        content = content
    )
}
