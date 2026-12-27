package com.wtpmonitor.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object WtpColors {
    val Bg = Color(0xFFE9EFF7)
    val Card = Color(0xFFF8FAFD)
    val Surface = Color(0xFFFFFFFF)
    val Ink = Color(0xFF0F2A4D)
    val Mute = Color(0xFF5D7090)
    val Line = Color(0xFFDBE4F0)
    val Blue = Color(0xFF1D63D6)
    val BlueLight = Color(0xFFE3EEFC)
    val Ok = Color(0xFF12A150)
    val OkLight = Color(0xFFE0F5E8)
    val Bad = Color(0xFFD62839)
    val BadLight = Color(0xFFFBE3E6)
    val BadBorder = Color(0xFFF2B9C0)
    val Off = Color(0xFF6B7A90)
    val OffLight = Color(0xFFE8EDF4)
    val Warn = Color(0xFFB26A00)
    val WarnLight = Color(0xFFFFF1D6)
    val WarnBorder = Color(0xFFF1D49B)
    val PipeOff = Color(0xFFCDD6E3)
    val PipeOn = Color(0xFF2F86EE)
    val BasinOuter = Color(0xFFC5CCD8)
    val BasinWater = Color(0xFF9EC3F0)
    val TankOuter = Color(0xFFDBE2EC)
    val TankBorder = Color(0xFFC3CDDA)
    val RotaryFill = Color(0xFFD7DDE8)
    val RotaryStroke = Color(0xFFB9C3D2)
    val PanelFill = Color(0xFFCFD6E2)
}

private val LightColors = lightColorScheme(
    primary = WtpColors.Blue,
    onPrimary = Color.White,
    secondary = WtpColors.Ok,
    onSecondary = Color.White,
    error = WtpColors.Bad,
    onError = Color.White,
    background = WtpColors.Bg,
    onBackground = WtpColors.Ink,
    surface = WtpColors.Surface,
    onSurface = WtpColors.Ink,
    surfaceVariant = WtpColors.Card,
    onSurfaceVariant = WtpColors.Mute,
    outline = WtpColors.Line
)

@Composable
fun WtpMonitorTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LightColors,
        content = content
    )
}
