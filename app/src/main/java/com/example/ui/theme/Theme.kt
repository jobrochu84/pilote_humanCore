package com.example.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable

private val HumanCoreDarkScheme = darkColorScheme(
    primary = BrushedGold,
    onPrimary = AnthraciteBackground,
    secondary = VerifiedEmerald,
    onSecondary = AnthraciteBackground,
    background = AnthraciteBackground,
    onBackground = IvoryInk,
    surface = AnthraciteSurface,
    onSurface = IvoryInk
)

private val HumanCoreLightScheme = lightColorScheme(
    primary = DeepBrushedGold,
    onPrimary = PaperSurface,
    secondary = DeepEmerald,
    onSecondary = PaperSurface,
    background = PaperBackground,
    onBackground = CharcoalInk,
    surface = PaperSurface,
    onSurface = CharcoalInk
)

@Composable
fun HumanCoreTheme(
    darkTheme: Boolean = true,
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) HumanCoreDarkScheme else HumanCoreLightScheme
    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        content = content
    )
}
