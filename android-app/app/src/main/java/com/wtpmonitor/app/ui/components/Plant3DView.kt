package com.wtpmonitor.app.ui.components

import android.annotation.SuppressLint
import android.graphics.RectF
import android.opengl.GLSurfaceView
import android.os.Handler
import android.os.Looper
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Fullscreen
import androidx.compose.material.icons.filled.FullscreenExit
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.wtpmonitor.app.data.Area
import com.wtpmonitor.app.data.PlantCatalog
import com.wtpmonitor.app.data.PumpState
import com.wtpmonitor.app.data.ShiftSchedule
import com.wtpmonitor.app.data.TodMode
import com.wtpmonitor.app.gl.PlantZones3D
import com.wtpmonitor.app.gl.QualityMode
import com.wtpmonitor.app.gl.ScreenLabel
import com.wtpmonitor.app.gl.ScreenLabelKind
import com.wtpmonitor.app.gl.TodSnapshot
import com.wtpmonitor.app.gl.WtpGlRenderer
import com.wtpmonitor.app.gl.ZoneDef3D
import com.wtpmonitor.app.ui.theme.WtpColors
import javax.microedition.khronos.egl.EGL10
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.egl.EGLDisplay
import kotlin.math.hypot
import kotlin.math.roundToInt

@Composable
fun Plant3DView(
    area: Area,
    pumps: Map<String, PumpState>,
    todMode: TodMode,
    nowMillis: Long,
    onTodChange: (TodMode) -> Unit,
    onOpenShiftSheet: () -> Unit,
    modifier: Modifier = Modifier
) {
    var fullscreen by remember { mutableStateOf(false) }
    var selectedZoneId by remember(area) { mutableStateOf<String?>(null) }
    var selectedPumpKey by remember(area) { mutableStateOf<String?>(null) }
    var showLabels by remember { mutableStateOf(true) }
    var xrayPipes by remember { mutableStateOf(false) }
    var qualityMode by remember { mutableStateOf(QualityMode.ULTRA) }
    var activePreset by remember(area) { mutableStateOf("miring") }

    if (!fullscreen) {
        Plant3DSurfaceHost(
            area = area,
            pumps = pumps,
            todMode = todMode,
            qualityMode = qualityMode,
            nowMillis = nowMillis,
            showLabels = showLabels,
            xrayPipes = xrayPipes,
            activePreset = activePreset,
            selectedZoneId = selectedZoneId,
            selectedPumpKey = selectedPumpKey,
            isFullscreen = false,
            onToggleFullscreen = { fullscreen = true },
            onToggleLabels = { showLabels = !showLabels },
            onToggleXray = { xrayPipes = !xrayPipes },
            onQualityChange = { qualityMode = it },
            onSelectPreset = { activePreset = it },
            onSelectZone = { id ->
                selectedZoneId = id
                if (id != null) selectedPumpKey = null
            },
            onSelectPump = { key ->
                selectedPumpKey = key
                if (key != null) selectedZoneId = null
            },
            onTodChange = onTodChange,
            onOpenShiftSheet = onOpenShiftSheet,
            modifier = modifier
                .fillMaxWidth()
                .height(500.dp)
                .clip(RoundedCornerShape(20.dp))
        )
    } else {
        // Reserve inline card space while the fullscreen GL surface is active so only one EGL context exists
        Box(
            contentAlignment = Alignment.Center,
            modifier = modifier
                .fillMaxWidth()
                .height(500.dp)
                .clip(RoundedCornerShape(20.dp))
                .background(Color(0xFF0F172A))
        ) {
            Text("Mode layar penuh 3D aktif", color = Color(0xFFCBD5E1), fontSize = 13.sp)
        }
        Dialog(
            onDismissRequest = { fullscreen = false },
            properties = DialogProperties(
                usePlatformDefaultWidth = false,
                decorFitsSystemWindows = false
            )
        ) {
            Plant3DSurfaceHost(
                area = area,
                pumps = pumps,
                todMode = todMode,
                qualityMode = qualityMode,
                nowMillis = nowMillis,
                showLabels = showLabels,
                xrayPipes = xrayPipes,
                activePreset = activePreset,
                selectedZoneId = selectedZoneId,
                selectedPumpKey = selectedPumpKey,
                isFullscreen = true,
                onToggleFullscreen = { fullscreen = false },
                onToggleLabels = { showLabels = !showLabels },
                onToggleXray = { xrayPipes = !xrayPipes },
                onQualityChange = { qualityMode = it },
                onSelectPreset = { activePreset = it },
                onSelectZone = { id ->
                    selectedZoneId = id
                    if (id != null) selectedPumpKey = null
                },
                onSelectPump = { key ->
                    selectedPumpKey = key
                    if (key != null) selectedZoneId = null
                },
                onTodChange = onTodChange,
                onOpenShiftSheet = onOpenShiftSheet,
                modifier = Modifier.fillMaxSize()
            )
        }
    }
}

@SuppressLint("ClickableViewAccessibility")
@Composable
private fun Plant3DSurfaceHost(
    area: Area,
    pumps: Map<String, PumpState>,
    todMode: TodMode,
    qualityMode: QualityMode,
    nowMillis: Long,
    showLabels: Boolean,
    xrayPipes: Boolean,
    activePreset: String,
    selectedZoneId: String?,
    selectedPumpKey: String?,
    isFullscreen: Boolean,
    onToggleFullscreen: () -> Unit,
    onToggleLabels: () -> Unit,
    onToggleXray: () -> Unit,
    onQualityChange: (QualityMode) -> Unit,
    onSelectPreset: (String) -> Unit,
    onSelectZone: (String?) -> Unit,
    onSelectPump: (String?) -> Unit,
    onTodChange: (TodMode) -> Unit,
    onOpenShiftSheet: () -> Unit,
    modifier: Modifier = Modifier
) {
    val mainHandler = remember { Handler(Looper.getMainLooper()) }
    val density = LocalDensity.current.density
    val lifecycleOwner = LocalLifecycleOwner.current

    var menuOpen by remember { mutableStateOf(false) }
    var sceneReady by remember { mutableStateOf(false) }
    var labels by remember { mutableStateOf<List<ScreenLabel>>(emptyList()) }
    var todSnap by remember {
        mutableStateOf(
            TodSnapshot(
                label = if (todMode == TodMode.AUTO) "Otomatis" else todMode.label,
                clockText = ShiftSchedule.formatClock(nowMillis),
                isNight = false
            )
        )
    }
    var glViewRef by remember { mutableStateOf<GLSurfaceView?>(null) }

    val renderer = remember {
        WtpGlRenderer(
            onLabelsUpdated = { next ->
                mainHandler.post { labels = next }
            },
            onTodSnapshot = { snap ->
                mainHandler.post { todSnap = snap }
            },
            onFirstFrameReady = {
                mainHandler.post { sceneReady = true }
            }
        )
    }

    LaunchedEffect(area, pumps, todMode, qualityMode, nowMillis, showLabels, xrayPipes, selectedPumpKey, selectedZoneId) {
        renderer.updateState(
            area = area,
            pumps = pumps,
            tod = todMode,
            quality = qualityMode,
            nowMs = nowMillis,
            labelsVisible = showLabels,
            xray = xrayPipes,
            selPump = selectedPumpKey,
            selZone = selectedZoneId
        )
    }

    DisposableEffect(lifecycleOwner, glViewRef) {
        val view = glViewRef
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> view?.onResume()
                Lifecycle.Event.ON_PAUSE -> view?.onPause()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            view?.onPause()
        }
    }

    val duty = remember(area, nowMillis) { ShiftSchedule.dutyAt(area, nowMillis) }
    val zones = remember(area) { PlantZones3D.forArea(area) }
    val presets = remember(area) { WtpGlRenderer.presetsFor(area) }
    val selectedZone: ZoneDef3D? = zones.firstOrNull { it.id == selectedZoneId }

    BoxWithConstraints(modifier = modifier.background(Color(0xFF0F172A))) {
        val boxWPx = with(LocalDensity.current) { maxWidth.toPx() }
        val boxHPx = with(LocalDensity.current) { maxHeight.toPx() }

        // Native OpenGL ES 3.0 surface with 4x MSAA fallback & 24-bit depth buffer
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { ctx ->
                val gv = GLSurfaceView(ctx)
                gv.setEGLContextClientVersion(3)
                gv.setEGLConfigChooser(MsaaConfigChooser())
                gv.preserveEGLContextOnPause = true
                gv.setRenderer(renderer)
                gv.renderMode = GLSurfaceView.RENDERMODE_CONTINUOUSLY

                var lastX = 0f
                var lastY = 0f
                var downX = 0f
                var downY = 0f
                var prevMidX = 0f
                var prevMidY = 0f
                var scaling = false
                var moved = false

                val scaleDetector = ScaleGestureDetector(
                    ctx,
                    object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
                        override fun onScaleBegin(detector: ScaleGestureDetector): Boolean {
                            scaling = true
                            prevMidX = detector.focusX
                            prevMidY = detector.focusY
                            return true
                        }

                        override fun onScale(detector: ScaleGestureDetector): Boolean {
                            val sf = detector.scaleFactor.coerceIn(0.75f, 1.35f)
                            val fx = detector.focusX
                            val fy = detector.focusY
                            val panDx = fx - prevMidX
                            val panDy = fy - prevMidY
                            prevMidX = fx
                            prevMidY = fy
                            gv.queueEvent {
                                renderer.zoomBy(1f / sf)
                                renderer.pan(panDx, panDy)
                            }
                            return true
                        }

                        override fun onScaleEnd(detector: ScaleGestureDetector) {
                            scaling = false
                        }
                    }
                )

                gv.setOnTouchListener { view, ev ->
                    scaleDetector.onTouchEvent(ev)
                    when (ev.actionMasked) {
                        MotionEvent.ACTION_DOWN -> {
                            lastX = ev.x
                            lastY = ev.y
                            downX = ev.x
                            downY = ev.y
                            moved = false
                            view.parent?.requestDisallowInterceptTouchEvent(true)
                        }
                        MotionEvent.ACTION_MOVE -> {
                            if (!scaling && ev.pointerCount == 1) {
                                val dx = ev.x - lastX
                                val dy = ev.y - lastY
                                lastX = ev.x
                                lastY = ev.y
                                if (hypot(ev.x - downX, ev.y - downY) > 10f * density) {
                                    moved = true
                                }
                                gv.queueEvent { renderer.orbit(dx, dy) }
                            } else if (ev.pointerCount >= 2) {
                                moved = true
                            }
                        }
                        MotionEvent.ACTION_UP -> {
                            view.parent?.requestDisallowInterceptTouchEvent(false)
                            if (!moved && !scaling) {
                                val tx = ev.x
                                val ty = ev.y
                                gv.queueEvent {
                                    val picked = renderer.pickPump(tx, ty, density)
                                    mainHandler.post { onSelectPump(picked) }
                                }
                            }
                        }
                        MotionEvent.ACTION_CANCEL -> {
                            view.parent?.requestDisallowInterceptTouchEvent(false)
                        }
                    }
                    true
                }

                glViewRef = gv
                gv
            }
        )

        // Smooth loading scrim while high-resolution procedural PBR textures & shaders compile
        AnimatedVisibility(
            visible = !sceneReady,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.fillMaxSize()
        ) {
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xE80F172A))
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    CircularProgressIndicator(
                        color = Color(0xFF60A5FA),
                        strokeWidth = 3.dp,
                        modifier = Modifier.size(32.dp)
                    )
                    Text(
                        text = "Memuat dunia & tekstur PBR 3D…",
                        color = Color(0xFFE2E8F0),
                        fontSize = 12.5.sp,
                        fontWeight = FontWeight.Medium
                    )
                }
            }
        }

        // Smart non-overlapping projected 3D labels
        if (sceneReady && showLabels && labels.isNotEmpty()) {
            OverlapCulledLabels(
                labels = labels,
                viewportW = boxWPx,
                viewportH = boxHPx,
                topInsetPx = with(LocalDensity.current) { (if (menuOpen) 224.dp else 62.dp).toPx() },
                bottomInsetPx = with(LocalDensity.current) { 64.dp.toPx() },
                density = density,
                onTapPump = { key -> onSelectPump(key) }
            )
        }

        // Top HUD bar (clean, uncluttered, collapsible menu)
        Row(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = if (isFullscreen) 18.dp else 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    shape = RoundedCornerShape(99.dp),
                    color = Color(0xD9FFFFFF),
                    shadowElevation = 2.dp
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(
                            Icons.Default.Schedule,
                            contentDescription = null,
                            tint = if (todSnap.isNight) Color(0xFF4F46E5) else WtpColors.Blue,
                            modifier = Modifier.size(13.dp)
                        )
                        Text(
                            "${todSnap.clockText} · ${todSnap.label}",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = WtpColors.Ink,
                            maxLines = 1
                        )
                    }
                }

                Surface(
                    shape = RoundedCornerShape(99.dp),
                    color = Color(0xD9FFFFFF),
                    shadowElevation = 2.dp,
                    modifier = Modifier.clickable(onClick = onOpenShiftSheet)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(8.dp)
                                .background(Color(duty.shift.colorHex), CircleShape)
                        )
                        Text(
                            "${duty.name} · ${duty.shift.label}",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = WtpColors.Ink,
                            maxLines = 1
                        )
                    }
                }
            }

            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    shape = CircleShape,
                    color = if (menuOpen) WtpColors.Blue else Color(0xD9FFFFFF),
                    shadowElevation = 2.dp,
                    modifier = Modifier
                        .size(34.dp)
                        .clickable { menuOpen = !menuOpen }
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            if (menuOpen) Icons.Default.Close else Icons.Default.Menu,
                            contentDescription = "Menu 3D",
                            tint = if (menuOpen) Color.White else WtpColors.Ink,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }

                Surface(
                    shape = CircleShape,
                    color = Color(0xD9FFFFFF),
                    shadowElevation = 2.dp,
                    modifier = Modifier
                        .size(34.dp)
                        .clickable(onClick = onToggleFullscreen)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            if (isFullscreen) Icons.Default.FullscreenExit else Icons.Default.Fullscreen,
                            contentDescription = if (isFullscreen) "Keluar layar penuh" else "Layar penuh",
                            tint = WtpColors.Ink,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }
        }

        // Collapsible control drawer (presets, time-of-day, labels, X-ray pipes)
        AnimatedVisibility(
            visible = menuOpen,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(top = if (isFullscreen) 60.dp else 52.dp, start = 10.dp, end = 10.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = Color(0xEBFFFFFF),
                border = BorderStroke(1.dp, Color(0x330F172A)),
                shadowElevation = 6.dp,
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    // Camera presets row
                    Text("Sudut kamera", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = WtpColors.Mute)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        presets.forEach { p ->
                            val selected = activePreset == p.id && selectedZoneId == null
                            PillChip(
                                label = p.label,
                                active = selected,
                                onClick = {
                                    onSelectPreset(p.id)
                                    onSelectZone(null)
                                    glViewRef?.queueEvent { renderer.applyPreset(p.id) }
                                }
                            )
                        }
                    }

                    // Lighting row
                    Text("Pencahayaan", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = WtpColors.Mute)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        TodMode.entries.forEach { m ->
                            PillChip(
                                label = m.label,
                                active = todMode == m,
                                onClick = { onTodChange(m) }
                            )
                        }
                    }

                    // Graphics quality row
                    Text("Kualitas grafis", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = WtpColors.Mute)
                    Row(
                        modifier = Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        QualityMode.entries.forEach { q ->
                            PillChip(
                                label = q.label,
                                active = qualityMode == q,
                                onClick = { onQualityChange(q) }
                            )
                        }
                    }

                    // Quick view toggles
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = if (showLabels) Color(0xFFEAF2FF) else WtpColors.Bg,
                            border = BorderStroke(1.dp, if (showLabels) WtpColors.Blue else WtpColors.Line),
                            modifier = Modifier
                                .weight(1f)
                                .clickable(onClick = onToggleLabels)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    if (showLabels) Icons.Default.Visibility else Icons.Default.VisibilityOff,
                                    contentDescription = null,
                                    tint = if (showLabels) WtpColors.Blue else WtpColors.Mute,
                                    modifier = Modifier.size(15.dp)
                                )
                                Text(
                                    if (showLabels) "Label tampil" else "Label sembunyi",
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (showLabels) WtpColors.Blue else WtpColors.Mute,
                                    maxLines = 1
                                )
                            }
                        }

                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = if (xrayPipes) Color(0xFFEAF2FF) else WtpColors.Bg,
                            border = BorderStroke(1.dp, if (xrayPipes) WtpColors.Blue else WtpColors.Line),
                            modifier = Modifier
                                .weight(1f)
                                .clickable(onClick = onToggleXray)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    Icons.Default.Layers,
                                    contentDescription = null,
                                    tint = if (xrayPipes) WtpColors.Blue else WtpColors.Mute,
                                    modifier = Modifier.size(15.dp)
                                )
                                Text(
                                    if (xrayPipes) "Pipa tembus: ON" else "Pipa tembus: OFF",
                                    fontSize = 11.5.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (xrayPipes) WtpColors.Blue else WtpColors.Mute,
                                    maxLines = 1
                                )
                            }
                        }
                    }
                }
            }
        }

        // Right-edge compact zoom controls
        Column(
            modifier = Modifier
                .align(Alignment.CenterEnd)
                .padding(end = 10.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Surface(
                shape = CircleShape,
                color = Color(0xD9FFFFFF),
                shadowElevation = 2.dp,
                modifier = Modifier
                    .size(34.dp)
                    .clickable { glViewRef?.queueEvent { renderer.zoomBy(0.78f) } }
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(Icons.Default.Add, contentDescription = "Perbesar", tint = WtpColors.Ink, modifier = Modifier.size(18.dp))
                }
            }
            Surface(
                shape = CircleShape,
                color = Color(0xD9FFFFFF),
                shadowElevation = 2.dp,
                modifier = Modifier
                    .size(34.dp)
                    .clickable { glViewRef?.queueEvent { renderer.zoomBy(1.28f) } }
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(Icons.Default.Remove, contentDescription = "Perkecil", tint = WtpColors.Ink, modifier = Modifier.size(18.dp))
                }
            }
        }

        // Selected Pump or Zone Detail Card above bottom chips
        selectedPumpKey?.let { key ->
            val st = pumps[key] ?: PumpState()
            val meta = PlantCatalog.PUMPS[key]
            val badgeText = when {
                !st.known -> "OFFLINE"
                st.isActiveTrip -> "TRIP"
                st.isActiveRun -> "RUN"
                else -> "STOP"
            }
            val badgeBg = when {
                st.isActiveTrip -> WtpColors.Bad
                st.isActiveRun -> WtpColors.Ok
                else -> WtpColors.Off
            }
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = Color(0xF0FFFFFF),
                border = BorderStroke(1.dp, Color(0x280F172A)),
                shadowElevation = 4.dp,
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .padding(start = 10.dp, end = 10.dp, bottom = if (isFullscreen) 72.dp else 56.dp)
                    .fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(meta?.longName ?: key, fontSize = 13.5.sp, fontWeight = FontWeight.Bold, color = WtpColors.Ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text("Kode $key · ${PlantCatalog.areaOf(key).label}", fontSize = 11.5.sp, color = WtpColors.Mute)
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(
                            modifier = Modifier
                                .background(badgeBg, RoundedCornerShape(8.dp))
                                .padding(horizontal = 10.dp, vertical = 4.dp)
                        ) {
                            Text(badgeText, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = Color.White)
                        }
                        Icon(
                            Icons.Default.Close,
                            contentDescription = "Tutup",
                            tint = WtpColors.Mute,
                            modifier = Modifier
                                .size(18.dp)
                                .clickable { onSelectPump(null) }
                        )
                    }
                }
            }
        } ?: selectedZone?.let { z ->
            val zRun = z.keys.count { pumps[it]?.isActiveRun == true }
            val zTrip = z.keys.count { pumps[it]?.isActiveTrip == true }
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = Color(0xF0FFFFFF),
                border = BorderStroke(1.dp, Color(0x280F172A)),
                shadowElevation = 4.dp,
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .padding(start = 10.dp, end = 10.dp, bottom = if (isFullscreen) 72.dp else 56.dp)
                    .fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(z.name, fontSize = 13.5.sp, fontWeight = FontWeight.Bold, color = WtpColors.Ink)
                        val info = if (z.keys.isEmpty()) "Fasilitas pendukung" else "${z.keys.size} pompa · $zRun RUN · $zTrip TRIP"
                        Text(info, fontSize = 11.5.sp, color = WtpColors.Mute)
                    }
                    Icon(
                        Icons.Default.Close,
                        contentDescription = "Tutup",
                        tint = WtpColors.Mute,
                        modifier = Modifier
                            .size(18.dp)
                            .clickable { onSelectZone(null) }
                    )
                }
            }
        }

        // Bottom scrollable zone chips
        Row(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 10.dp, vertical = if (isFullscreen) 22.dp else 10.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            ZoneChip(
                label = "Semua area",
                dotColor = WtpColors.Blue,
                selected = selectedZoneId == null,
                onClick = {
                    onSelectZone(null)
                    glViewRef?.queueEvent { renderer.applyPreset("miring") }
                }
            )
            zones.forEach { z ->
                val anyTrip = z.keys.any { pumps[it]?.isActiveTrip == true }
                val anyRun = z.keys.any { pumps[it]?.isActiveRun == true }
                val dot = when {
                    anyTrip -> WtpColors.Bad
                    anyRun -> WtpColors.Ok
                    z.keys.isNotEmpty() -> WtpColors.Off
                    else -> Color(0xFF000000L or (z.colorRgb.toLong() and 0xFFFFFFL))
                }
                ZoneChip(
                    label = z.short,
                    dotColor = dot,
                    selected = selectedZoneId == z.id,
                    onClick = {
                        onSelectZone(z.id)
                        glViewRef?.queueEvent {
                            renderer.flyTo(z.camTarget, z.camR, z.camAz, z.camPol)
                        }
                    }
                )
            }
        }
    }
}

@Composable
private fun PillChip(label: String, active: Boolean, onClick: () -> Unit) {
    Surface(
        shape = RoundedCornerShape(99.dp),
        color = if (active) WtpColors.Blue else WtpColors.Bg,
        border = BorderStroke(1.dp, if (active) WtpColors.Blue else WtpColors.Line),
        modifier = Modifier.clickable(onClick = onClick)
    ) {
        Text(
            text = label,
            fontSize = 11.5.sp,
            fontWeight = FontWeight.SemiBold,
            color = if (active) Color.White else WtpColors.Ink,
            maxLines = 1,
            modifier = Modifier.padding(horizontal = 11.dp, vertical = 6.dp)
        )
    }
}

@Composable
private fun ZoneChip(label: String, dotColor: Color, selected: Boolean, onClick: () -> Unit) {
    Surface(
        shape = RoundedCornerShape(99.dp),
        color = if (selected) WtpColors.Blue else Color(0xE0FFFFFF),
        shadowElevation = 2.dp,
        modifier = Modifier.clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(7.dp)
                    .background(if (selected) Color.White else dotColor, CircleShape)
            )
            Text(
                text = label,
                fontSize = 11.5.sp,
                fontWeight = FontWeight.SemiBold,
                color = if (selected) Color.White else WtpColors.Ink,
                maxLines = 1
            )
        }
    }
}

/**
 * Places projected 3D pill badges using priority order and skips any badge
 * whose screen rectangle collides with an already drawn higher-priority badge.
 */
@Composable
private fun OverlapCulledLabels(
    labels: List<ScreenLabel>,
    viewportW: Float,
    viewportH: Float,
    topInsetPx: Float,
    bottomInsetPx: Float,
    density: Float,
    onTapPump: (String) -> Unit
) {
    val kept = remember(labels, viewportW, viewportH, topInsetPx, bottomInsetPx) {
        val sorted = labels.sortedByDescending { it.priority }
        val placed = ArrayList<RectF>(sorted.size)
        val result = ArrayList<ScreenLabel>(sorted.size)
        val pad = 4f * density
        val sideMargin = 10f * density
        sorted.forEach { l ->
            val halfW = ((l.text.length + l.subText.length) * 3.4f + (if (l.dotArgb != null) 14f else 10f)) * density
            val halfH = (if (l.kind == ScreenLabelKind.SELECTED_PUMP) 14f else 11f) * density
            if (l.x - halfW < sideMargin || l.x + halfW > viewportW - sideMargin) return@forEach
            if (l.y - halfH < topInsetPx || l.y + halfH > viewportH - bottomInsetPx) return@forEach
            val rect = RectF(l.x - halfW - pad, l.y - halfH - pad, l.x + halfW + pad, l.y + halfH + pad)
            if (placed.none { RectF.intersects(it, rect) }) {
                placed.add(rect)
                result.add(l)
            }
        }
        result
    }

    Layout(
        content = {
            kept.forEach { l ->
                val pKey = l.pumpKey
                val clickMod = if (pKey != null) {
                    Modifier.clickable { onTapPump(pKey) }
                } else {
                    Modifier
                }
                Surface(
                    shape = RoundedCornerShape(99.dp),
                    color = Color(l.bgArgb),
                    shadowElevation = if (l.kind == ScreenLabelKind.SELECTED_PUMP) 4.dp else 1.dp,
                    modifier = clickMod
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        l.dotArgb?.let { d ->
                            Box(
                                modifier = Modifier
                                    .size(6.dp)
                                    .background(Color(d), CircleShape)
                            )
                        }
                        Text(
                            text = if (l.subText.isNotEmpty()) "${l.text} · ${l.subText}" else l.text,
                            color = Color(l.fgArgb),
                            fontSize = if (l.kind == ScreenLabelKind.FACILITY) 10.sp else 10.5.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1
                        )
                    }
                }
            }
        },
        modifier = Modifier.fillMaxSize()
    ) { measurables, constraints ->
        val childConstraints = constraints.copy(minWidth = 0, minHeight = 0)
        val placeables = measurables.map { it.measure(childConstraints) }
        layout(constraints.maxWidth, constraints.maxHeight) {
            placeables.forEachIndexed { idx, p ->
                val l = kept[idx]
                p.place(
                    (l.x - p.width / 2f).roundToInt(),
                    (l.y - p.height / 2f).roundToInt()
                )
            }
        }
    }
}

/**
 * Custom EGLConfigChooser requesting RGBA8888 + 24-bit depth with hardware MSAA.
 * Tries 4x MSAA -> 2x MSAA -> 0x MSAA gracefully across mobile GPUs.
 */
private class MsaaConfigChooser : GLSurfaceView.EGLConfigChooser {
    override fun chooseConfig(egl: EGL10, display: EGLDisplay): EGLConfig {
        val esBits = intArrayOf(EGL_OPENGL_ES3_BIT_KHR, EGL_OPENGL_ES2_BIT)
        val sampleTiers = intArrayOf(4, 2, 0)
        for (bit in esBits) {
            for (samples in sampleTiers) {
                val cfg = tryPickConfig(egl, display, bit, samples)
                if (cfg != null) return cfg
            }
        }
        // Final minimal fallback (RGBA8 + depth16)
        val fallbackAttribs = intArrayOf(
            EGL10.EGL_RENDERABLE_TYPE, EGL_OPENGL_ES2_BIT,
            EGL10.EGL_RED_SIZE, 8,
            EGL10.EGL_GREEN_SIZE, 8,
            EGL10.EGL_BLUE_SIZE, 8,
            EGL10.EGL_ALPHA_SIZE, 8,
            EGL10.EGL_DEPTH_SIZE, 16,
            EGL10.EGL_NONE
        )
        val numCfg = IntArray(1)
        egl.eglChooseConfig(display, fallbackAttribs, null, 0, numCfg)
        if (numCfg[0] > 0) {
            val configs = arrayOfNulls<EGLConfig>(numCfg[0])
            egl.eglChooseConfig(display, fallbackAttribs, configs, numCfg[0], numCfg)
            configs.firstOrNull()?.let { return it }
        }
        throw IllegalArgumentException("Perangkat tidak mendukung konfigurasi OpenGL ES 3.0 yang sesuai.")
    }

    private fun tryPickConfig(egl: EGL10, display: EGLDisplay, esBit: Int, samples: Int): EGLConfig? {
        val attribs = if (samples > 0) {
            intArrayOf(
                EGL10.EGL_RENDERABLE_TYPE, esBit,
                EGL10.EGL_SURFACE_TYPE, EGL10.EGL_WINDOW_BIT,
                EGL10.EGL_RED_SIZE, 8,
                EGL10.EGL_GREEN_SIZE, 8,
                EGL10.EGL_BLUE_SIZE, 8,
                EGL10.EGL_ALPHA_SIZE, 8,
                EGL10.EGL_DEPTH_SIZE, 24,
                EGL10.EGL_STENCIL_SIZE, 0,
                EGL10.EGL_SAMPLE_BUFFERS, 1,
                EGL10.EGL_SAMPLES, samples,
                EGL10.EGL_NONE
            )
        } else {
            intArrayOf(
                EGL10.EGL_RENDERABLE_TYPE, esBit,
                EGL10.EGL_SURFACE_TYPE, EGL10.EGL_WINDOW_BIT,
                EGL10.EGL_RED_SIZE, 8,
                EGL10.EGL_GREEN_SIZE, 8,
                EGL10.EGL_BLUE_SIZE, 8,
                EGL10.EGL_ALPHA_SIZE, 8,
                EGL10.EGL_DEPTH_SIZE, 24,
                EGL10.EGL_STENCIL_SIZE, 0,
                EGL10.EGL_NONE
            )
        }
        val numCfg = IntArray(1)
        if (!egl.eglChooseConfig(display, attribs, null, 0, numCfg) || numCfg[0] <= 0) {
            return null
        }
        val configs = arrayOfNulls<EGLConfig>(numCfg[0])
        if (!egl.eglChooseConfig(display, attribs, configs, numCfg[0], numCfg)) {
            return null
        }
        val value = IntArray(1)
        for (cfg in configs) {
            if (cfg == null) continue
            val r = readAttrib(egl, display, cfg, EGL10.EGL_RED_SIZE, value)
            val g = readAttrib(egl, display, cfg, EGL10.EGL_GREEN_SIZE, value)
            val b = readAttrib(egl, display, cfg, EGL10.EGL_BLUE_SIZE, value)
            val d = readAttrib(egl, display, cfg, EGL10.EGL_DEPTH_SIZE, value)
            val s = readAttrib(egl, display, cfg, EGL10.EGL_SAMPLES, value)
            if (r == 8 && g == 8 && b == 8 && d >= 24 && s >= samples) {
                return cfg
            }
        }
        return configs.firstOrNull()
    }

    private fun readAttrib(
        egl: EGL10,
        display: EGLDisplay,
        config: EGLConfig,
        attrib: Int,
        out: IntArray
    ): Int {
        return if (egl.eglGetConfigAttrib(display, config, attrib, out)) out[0] else 0
    }

    companion object {
        private const val EGL_OPENGL_ES2_BIT = 0x0004
        private const val EGL_OPENGL_ES3_BIT_KHR = 0x0040
    }
}
