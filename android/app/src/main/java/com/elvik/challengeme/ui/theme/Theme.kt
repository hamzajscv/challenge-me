package com.elvik.challengeme.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight

val Gold = Color(0xFFD4AF37)
val GoldLight = Color(0xFFF0D779)
val BackgroundDark = Color(0xFF0B0B0B)
val SurfaceDark = Color(0xFF171717)
val SurfaceElevated = Color(0xFF232323)
val TextDark = Color(0xFFFFFFFF)
val MutedDark = Color(0xFFA8A8A8)

val DarkColors = darkColorScheme(
    primary = Gold,
    onPrimary = Color(0xFF0B0B0B),
    primaryContainer = Color(0xFF3D3212),
    onPrimaryContainer = GoldLight,
    secondary = GoldLight,
    onSecondary = BackgroundDark,
    background = BackgroundDark,
    onBackground = TextDark,
    surface = SurfaceDark,
    onSurface = TextDark,
    surfaceVariant = SurfaceElevated,
    onSurfaceVariant = MutedDark,
    error = Color(0xFFEF5350),
    onError = Color.White,
    outline = Color(0xFF3A3A3A)
)

val LightColors = lightColorScheme(
    primary = Color(0xFF8A6D00),
    onPrimary = Color.White,
    primaryContainer = Color(0xFFFFE8A8),
    onPrimaryContainer = Color(0xFF3D3212),
    background = Color(0xFFFAF9F6),
    onBackground = Color(0xFF151515),
    surface = Color.White,
    onSurface = Color(0xFF151515),
    surfaceVariant = Color(0xFFF0EEE9),
    onSurfaceVariant = Color(0xFF5C5C5C),
    error = Color(0xFFB3261E)
)

@Composable
fun ChallengeMeTheme(themeMode: Int = 0, content: @Composable () -> Unit) {
    val dark = when (themeMode) {
        1 -> true
        2 -> false
        else -> isSystemInDarkTheme()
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
