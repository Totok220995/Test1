package com.wtpmonitor.app.ui.components

import android.graphics.Paint
import android.graphics.Typeface
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wtpmonitor.app.data.Area
import com.wtpmonitor.app.data.PumpState
import com.wtpmonitor.app.ui.theme.WtpColors

private data class ChipBounds(val key: String, val rect: Rect)

private data class PipeDef(val pts: List<Pair<Float, Float>>, val active: Boolean)

@Composable
fun Schematic2D(
    area: Area,
    pumps: Map<String, PumpState>,
    selectedKey: String?,
    onSelectPump: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val transition = rememberInfiniteTransition(label = "schematic")
    val flowPhase by transition.animateFloat(
        initialValue = 0f,
        targetValue = 20f,
        animationSpec = infiniteRepeatable(
            animation = tween(900, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "flow"
    )
    val fanAngle by transition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(
            animation = tween(1100, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "fan"
    )

    val viewW = 1400f
    val viewH = if (area == Area.WWT) 740f else 690f
    val canvasDpW = 920.dp
    val canvasDpH = (920f * (viewH / viewW)).dp
    val scrollState = rememberScrollState()

    val chipBounds = remember(area) {
        if (area == Area.WWT) {
            listOf(
                ChipBounds("INF1", Rect(300f, 130f, 450f, 188f)),
                ChipBounds("INF2", Rect(300f, 220f, 450f, 278f)),
                ChipBounds("PIT1", Rect(1000f, 130f, 1150f, 188f)),
                ChipBounds("PIT2", Rect(1000f, 220f, 1150f, 278f)),
                ChipBounds("SEC1", Rect(540f, 560f, 690f, 618f)),
                ChipBounds("SEC2", Rect(540f, 630f, 690f, 688f))
            )
        } else {
            listOf(
                ChipBounds("SUM1", Rect(34f, 182f, 172f, 240f)),
                ChipBounds("SUM2", Rect(182f, 182f, 320f, 240f)),
                ChipBounds("SUM3", Rect(330f, 182f, 468f, 240f)),
                ChipBounds("SUM4", Rect(478f, 182f, 616f, 240f)),
                ChipBounds("DIS1", Rect(880f, 75f, 1030f, 133f)),
                ChipBounds("DIS2", Rect(880f, 175f, 1030f, 233f)),
                ChipBounds("UV1", Rect(460f, 406f, 610f, 464f)),
                ChipBounds("UV2", Rect(460f, 516f, 610f, 574f))
            )
        }
    }

    val density = LocalDensity.current

    Box(
        modifier = modifier
            .fillMaxWidth()
            .background(WtpColors.Card)
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(scrollState)
                .padding(12.dp)
        ) {
            Canvas(
                modifier = Modifier
                    .width(canvasDpW)
                    .height(canvasDpH)
                    .pointerInput(area, chipBounds) {
                        detectTapGestures { offset ->
                            val sx = viewW / with(density) { canvasDpW.toPx() }
                            val sy = viewH / with(density) { canvasDpH.toPx() }
                            val vx = offset.x * sx
                            val vy = offset.y * sy
                            val hit = chipBounds.firstOrNull { it.rect.contains(Offset(vx, vy)) }
                            if (hit != null) {
                                onSelectPump(hit.key)
                            }
                        }
                    }
            ) {
                val sx = size.width / viewW
                val sy = size.height / viewH
                val s = minOf(sx, sy)

                fun isOn(key: String) = pumps[key]?.isActiveRun == true

                if (area == Area.WWT) {
                    val infOn = isOn("INF1") || isOn("INF2")
                    val pitOn = isOn("PIT1") || isOn("PIT2")

                    drawFrame(20f, 20f, 1360f, 310f, "1. INFLUENT TO EQUALIZATION", s)
                    drawFrame(20f, 350f, 1360f, 370f, "2. BIOLOGICAL TREATMENT & CLARIFICATION", s)

                    val wwtPipes = listOf(
                        PipeDef(listOf(60f to 205f, 170f to 205f), infOn),
                        PipeDef(listOf(260f to 159f, 300f to 159f), isOn("INF1")),
                        PipeDef(listOf(260f to 249f, 300f to 249f), isOn("INF2")),
                        PipeDef(listOf(450f to 159f, 500f to 159f, 500f to 205f, 540f to 205f), isOn("INF1")),
                        PipeDef(listOf(450f to 249f, 500f to 249f, 500f to 205f), isOn("INF2")),
                        PipeDef(listOf(670f to 205f, 738f to 205f), infOn),
                        PipeDef(listOf(862f to 205f, 910f to 205f), infOn),
                        PipeDef(listOf(980f to 159f, 1000f to 159f), isOn("PIT1")),
                        PipeDef(listOf(980f to 249f, 1000f to 249f), isOn("PIT2")),
                        PipeDef(listOf(1150f to 159f, 1190f to 159f, 1190f to 200f, 1230f to 200f), isOn("PIT1")),
                        PipeDef(listOf(1150f to 249f, 1190f to 249f, 1190f to 200f), isOn("PIT2")),
                        PipeDef(listOf(1295f to 265f, 1295f to 340f, 36f to 340f, 36f to 505f, 80f to 505f), pitOn),
                        PipeDef(listOf(460f to 505f, 725f to 505f), pitOn),
                        PipeDef(listOf(875f to 505f, 962f to 505f), pitOn),
                        PipeDef(listOf(1058f to 505f, 1140f to 505f), pitOn),
                        PipeDef(listOf(800f to 580f, 800f to 589f, 690f to 589f), isOn("SEC1")),
                        PipeDef(listOf(800f to 589f, 800f to 659f, 690f to 659f), isOn("SEC2")),
                        PipeDef(listOf(540f to 589f, 500f to 589f, 500f to 625f, 300f to 625f, 300f to 592f), isOn("SEC1")),
                        PipeDef(listOf(540f to 659f, 500f to 659f, 500f to 625f), isOn("SEC2"))
                    )
                    wwtPipes.forEach { drawPipe(it, flowPhase, s) }

                    drawLabel(58f, 188f, "Input Produksi", s, alignLeft = true)
                    drawBasin(170f, 120f, 90f, 170f, s)
                    drawLabel(215f, 108f, "BAK INFLUENT", s)

                    // Rotary screen
                    drawRoundRect(
                        color = WtpColors.RotaryFill,
                        topLeft = Offset(540f * s, 180f * s),
                        size = Size(130f * s, 50f * s),
                        cornerRadius = CornerRadius(25f * s)
                    )
                    drawRoundRect(
                        color = WtpColors.RotaryStroke,
                        topLeft = Offset(540f * s, 180f * s),
                        size = Size(130f * s, 50f * s),
                        cornerRadius = CornerRadius(25f * s),
                        style = Stroke(width = 2f * s)
                    )
                    listOf(570f, 595f, 620f, 645f).forEach { rx ->
                        drawLine(
                            color = WtpColors.RotaryStroke,
                            start = Offset(rx * s, 187f * s),
                            end = Offset(rx * s, 223f * s),
                            strokeWidth = 2.5f * s
                        )
                    }
                    drawLabel(605f, 168f, "ROTARY SCREEN", s)

                    drawTank(800f, 205f, 62f, "PRIMARY", "TANK", s, false)
                    drawBasin(910f, 130f, 70f, 150f, s)
                    drawLabel(945f, 118f, "PUMP PIT TANK", s)
                    drawBasin(1230f, 145f, 130f, 120f, s)
                    drawLabel(1295f, 133f, "BAK EKUALISASI", s)

                    drawBasin(80f, 420f, 380f, 170f, s)
                    drawLabel(270f, 410f, "BAK AERASI", s)
                    drawTank(800f, 505f, 75f, "SECONDARY", "TANK", s, false)
                    drawTank(1010f, 505f, 48f, "EFFLUENT", "TANK", s, true)

                    drawLabel(1190f, 462f, "Menuju Kali", s, small = true)
                    drawBox(1140f, 475f, 100f, 60f, "KALI", dark = true, s = s)
                    drawLabel(400f, 650f, "RAS recycle", s)
                    drawLabel(615f, 708f, "POMPA RAS", s)
                } else {
                    val sumOn = listOf("SUM1", "SUM2", "SUM3", "SUM4").any { isOn(it) }
                    val disOn = isOn("DIS1") || isOn("DIS2")
                    val uvOn = isOn("UV1") || isOn("UV2")

                    drawFrame(20f, 20f, 616f, 296f, "1. AREA SUMUR", s)
                    drawFrame(660f, 20f, 720f, 290f, "2. TANKI DISTRIBUSI", s)
                    drawFrame(20f, 330f, 1360f, 340f, "3. AREA WTP UV", s)

                    val utlPipes = mutableListOf<PipeDef>()
                    for (i in 0 until 4) {
                        val wx = 34f + i * 148f
                        utlPipes.add(PipeDef(listOf(wx + 69f to 240f, wx + 69f to 282f), isOn("SUM${i + 1}")))
                    }
                    utlPipes.addAll(
                        listOf(
                            PipeDef(listOf(103f to 282f, 655f to 282f, 655f to 150f, 690f to 150f), sumOn),
                            PipeDef(listOf(830f to 150f, 855f to 150f, 855f to 104f, 880f to 104f), isOn("DIS1")),
                            PipeDef(listOf(855f to 150f, 855f to 204f, 880f to 204f), isOn("DIS2")),
                            PipeDef(listOf(1030f to 104f, 1100f to 104f), isOn("DIS1")),
                            PipeDef(listOf(1030f to 204f, 1100f to 204f), isOn("DIS2")),
                            PipeDef(listOf(1100f to 85f, 1100f to 215f), disOn),
                            PipeDef(listOf(1100f to 85f, 1200f to 85f), disOn),
                            PipeDef(listOf(1100f to 150f, 1200f to 150f), disOn),
                            PipeDef(listOf(1100f to 215f, 1200f to 215f), disOn),
                            PipeDef(listOf(190f to 490f, 250f to 490f), isOn("SUM2")),
                            PipeDef(listOf(390f to 490f, 430f to 490f, 430f to 435f, 460f to 435f), isOn("UV1")),
                            PipeDef(listOf(430f to 490f, 430f to 545f, 460f to 545f), isOn("UV2")),
                            PipeDef(listOf(610f to 435f, 660f to 435f, 660f to 490f, 725f to 490f), isOn("UV1")),
                            PipeDef(listOf(610f to 545f, 660f to 545f, 660f to 490f), isOn("UV2")),
                            PipeDef(listOf(835f to 490f, 900f to 490f), uvOn),
                            PipeDef(listOf(900f to 490f, 900f to 430f, 980f to 430f), uvOn),
                            PipeDef(listOf(900f to 490f, 900f to 550f, 980f to 550f), uvOn)
                        )
                    )
                    utlPipes.forEach { drawPipe(it, flowPhase, s) }

                    // 4 Sumur pits + panels + LEDs
                    for (i in 0 until 4) {
                        val x = 34f + i * 148f
                        val st = pumps["SUM${i + 1}"]
                        drawLabel(x + 69f, 94f, "SUMUR ${i + 1}", s)
                        drawRoundRect(
                            color = Color(0xFFE1E7F0),
                            topLeft = Offset((x + 8f) * s, 104f * s),
                            size = Size(92f * s, 64f * s),
                            cornerRadius = CornerRadius(8f * s)
                        )
                        drawRoundRect(
                            color = WtpColors.TankBorder,
                            topLeft = Offset((x + 8f) * s, 104f * s),
                            size = Size(92f * s, 64f * s),
                            cornerRadius = CornerRadius(8f * s),
                            style = Stroke(width = 1.5f * s)
                        )
                        drawRoundRect(
                            color = WtpColors.BasinWater,
                            topLeft = Offset((x + 16f) * s, 112f * s),
                            size = Size(76f * s, 48f * s),
                            cornerRadius = CornerRadius(4f * s)
                        )
                        drawRoundRect(
                            color = WtpColors.PanelFill,
                            topLeft = Offset((x + 106f) * s, 110f * s),
                            size = Size(26f * s, 46f * s),
                            cornerRadius = CornerRadius(5f * s)
                        )
                        val ledColor = when {
                            st?.isActiveTrip == true -> WtpColors.Bad
                            st?.isActiveRun == true -> Color(0xFF1FB76A)
                            else -> Color(0xFFB9C3D2)
                        }
                        drawCircle(
                            color = ledColor,
                            radius = 5f * s,
                            center = Offset((x + 119f) * s, 123f * s)
                        )
                    }

                    drawTank(760f, 150f, 70f, "TANKI", "DISTRIBUSI", s, false)
                    drawLabel(1275f, 50f, "Menuju Area:", s, small = true)
                    drawBox(1200f, 63f, 150f, 44f, "OFFICE", dark = false, s = s)
                    drawBox(1200f, 128f, 150f, 44f, "PRODUKSI", dark = false, s = s)
                    drawBox(1200f, 193f, 150f, 44f, "WWT", dark = false, s = s)

                    drawBox(30f, 465f, 160f, 50f, "Input dari Sumur 2", dark = true, s = s)
                    drawTank(320f, 490f, 70f, "TANKI", "WTP UV", s, false)
                    drawTank(780f, 490f, 55f, "FILTER", "UV", s, true)
                    drawBox(980f, 408f, 170f, 44f, "LINE TEMPE", dark = false, s = s)
                    drawBox(980f, 528f, 170f, 44f, "LINE PUFF", dark = false, s = s)
                }

                // Draw interactive pump chips on top
                chipBounds.forEach { cb ->
                    drawPumpChip(
                        key = cb.key,
                        rect = cb.rect,
                        state = pumps[cb.key],
                        isSelected = selectedKey == cb.key,
                        fanAngle = fanAngle,
                        s = s
                    )
                }
            }
        }

        if (scrollState.value < 20 && scrollState.maxValue > 10) {
            Text(
                text = "Geser untuk melihat seluruh skema",
                color = WtpColors.Mute,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 8.dp)
                    .background(Color.White.copy(alpha = 0.92f), RoundedCornerShape(99.dp))
                    .padding(horizontal = 14.dp, vertical = 4.dp)
            )
        }
    }
}

private fun DrawScope.drawFrame(x: Float, y: Float, w: Float, h: Float, title: String, s: Float) {
    drawRoundRect(
        color = Color(0xFFFBFDFF),
        topLeft = Offset(x * s, y * s),
        size = Size(w * s, h * s),
        cornerRadius = CornerRadius(22f * s)
    )
    drawRoundRect(
        color = WtpColors.Line,
        topLeft = Offset(x * s, y * s),
        size = Size(w * s, h * s),
        cornerRadius = CornerRadius(22f * s),
        style = Stroke(width = 2f * s)
    )
    drawCanvasText(title, (x + 26f) * s, (y + 35f) * s, 18.5f * s, WtpColors.Blue, bold = true, align = Paint.Align.LEFT)
}

private fun DrawScope.drawPipe(pipe: PipeDef, phase: Float, s: Float) {
    if (pipe.pts.size < 2) return
    val path = Path().apply {
        moveTo(pipe.pts[0].first * s, pipe.pts[0].second * s)
        for (i in 1 until pipe.pts.size) {
            lineTo(pipe.pts[i].first * s, pipe.pts[i].second * s)
        }
    }
    drawPath(
        path = path,
        color = if (pipe.active) WtpColors.PipeOn else WtpColors.PipeOff,
        style = Stroke(width = 9f * s, join = StrokeJoin.Round, cap = StrokeCap.Round)
    )
    if (pipe.active) {
        drawPath(
            path = path,
            color = Color.White,
            style = Stroke(
                width = 2.5f * s,
                join = StrokeJoin.Round,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(7f * s, 13f * s), -phase * s)
            )
        )
    }
}

private fun DrawScope.drawBasin(x: Float, y: Float, w: Float, h: Float, s: Float) {
    drawRoundRect(
        color = WtpColors.BasinOuter,
        topLeft = Offset(x * s, y * s),
        size = Size(w * s, h * s),
        cornerRadius = CornerRadius(8f * s)
    )
    drawRoundRect(
        color = WtpColors.BasinWater,
        topLeft = Offset((x + 10f) * s, (y + 10f) * s),
        size = Size((w - 20f) * s, (h - 20f) * s),
        cornerRadius = CornerRadius(4f * s)
    )
}

private fun DrawScope.drawTank(cx: Float, cy: Float, r: Float, line1: String, line2: String, s: Float, small: Boolean) {
    drawCircle(color = WtpColors.TankOuter, radius = r * s, center = Offset(cx * s, cy * s))
    drawCircle(
        color = WtpColors.TankBorder,
        radius = r * s,
        center = Offset(cx * s, cy * s),
        style = Stroke(width = 2f * s)
    )
    drawCircle(color = WtpColors.BasinWater, radius = (r - 14f) * s, center = Offset(cx * s, cy * s))
    val fontSize = (if (small) 12.5f else 15f) * s
    drawCanvasText(line1, cx * s, (cy - 3f) * s, fontSize, Color(0xFF16294A), bold = true)
    drawCanvasText(line2, cx * s, (cy + 14f) * s, fontSize, Color(0xFF16294A), bold = true)
}

private fun DrawScope.drawBox(x: Float, y: Float, w: Float, h: Float, text: String, dark: Boolean, s: Float) {
    drawRoundRect(
        color = if (dark) WtpColors.BlueLight else Color.White,
        topLeft = Offset(x * s, y * s),
        size = Size(w * s, h * s),
        cornerRadius = CornerRadius(10f * s)
    )
    drawRoundRect(
        color = WtpColors.Line,
        topLeft = Offset(x * s, y * s),
        size = Size(w * s, h * s),
        cornerRadius = CornerRadius(10f * s),
        style = Stroke(width = 2f * s)
    )
    drawCanvasText(text, (x + w / 2f) * s, (y + h / 2f + 5f) * s, 14.5f * s, Color(0xFF16294A), bold = true)
}

private fun DrawScope.drawLabel(x: Float, y: Float, text: String, s: Float, small: Boolean = false, alignLeft: Boolean = false) {
    drawCanvasText(
        text = text,
        x = x * s,
        y = y * s,
        textSize = (if (small) 13f else 15f) * s,
        color = if (small) WtpColors.Mute else Color(0xFF16294A),
        bold = !small,
        align = if (alignLeft) Paint.Align.LEFT else Paint.Align.CENTER
    )
}

private fun DrawScope.drawPumpChip(
    key: String,
    rect: Rect,
    state: PumpState?,
    isSelected: Boolean,
    fanAngle: Float,
    s: Float
) {
    val known = state?.known == true
    val isTrip = known && state?.trip == true
    val isRun = known && state?.run == true && !isTrip

    val borderCol = when {
        isSelected -> WtpColors.Blue
        isTrip -> WtpColors.Bad
        else -> WtpColors.Line
    }
    val borderW = if (isSelected) 3f else if (isTrip) 2.5f else 2f

    drawRoundRect(
        color = Color.White,
        topLeft = Offset(rect.left * s, rect.top * s),
        size = Size(rect.width * s, rect.height * s),
        cornerRadius = CornerRadius(13f * s)
    )
    drawRoundRect(
        color = borderCol,
        topLeft = Offset(rect.left * s, rect.top * s),
        size = Size(rect.width * s, rect.height * s),
        cornerRadius = CornerRadius(13f * s),
        style = Stroke(width = borderW * s)
    )

    // Impeller circle + blades
    val fanCenter = Offset((rect.left + 32f) * s, (rect.top + 29f) * s)
    val fanCol = when {
        !known -> Color(0xFF9AA7BB)
        isTrip -> WtpColors.Bad
        else -> WtpColors.Blue
    }
    drawCircle(color = fanCol, radius = 19f * s, center = fanCenter)

    rotate(degrees = if (isRun) fanAngle else 0f, pivot = fanCenter) {
        drawLine(
            color = Color.White,
            start = Offset(fanCenter.x - 9f * s, fanCenter.y),
            end = Offset(fanCenter.x + 9f * s, fanCenter.y),
            strokeWidth = 4.5f * s,
            cap = StrokeCap.Round
        )
        drawLine(
            color = Color.White,
            start = Offset(fanCenter.x, fanCenter.y - 9f * s),
            end = Offset(fanCenter.x, fanCenter.y + 9f * s),
            strokeWidth = 4.5f * s,
            cap = StrokeCap.Round
        )
    }

    val statusText = when {
        !known -> "-"
        isTrip -> "TRIP"
        isRun -> "RUN"
        else -> "STOP"
    }
    val statusCol = when {
        isTrip -> WtpColors.Bad
        isRun -> WtpColors.Ok
        else -> WtpColors.Off
    }
    val dotCol = when {
        isTrip -> WtpColors.Bad
        isRun -> WtpColors.Ok
        else -> Color(0xFF7D8AA0)
    }

    drawCanvasText(key, (rect.left + 62f) * s, (rect.top + 27f) * s, 16f * s, Color(0xFF16294A), bold = true, align = Paint.Align.LEFT)
    drawCanvasText(statusText, (rect.left + 62f) * s, (rect.top + 46f) * s, 13.5f * s, statusCol, bold = true, align = Paint.Align.LEFT)
    drawCircle(color = dotCol, radius = 5.5f * s, center = Offset((rect.right - 17f) * s, (rect.top + 17f) * s))
}

private fun DrawScope.drawCanvasText(
    text: String,
    x: Float,
    y: Float,
    textSize: Float,
    color: Color,
    bold: Boolean = false,
    align: Paint.Align = Paint.Align.CENTER
) {
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        this.color = color.toArgb()
        this.textSize = textSize
        this.textAlign = align
        this.typeface = if (bold) Typeface.create(Typeface.DEFAULT, Typeface.BOLD) else Typeface.DEFAULT
    }
    drawContext.canvas.nativeCanvas.drawText(text, x, y, paint)
}
