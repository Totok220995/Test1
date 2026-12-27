package com.wtpmonitor.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bluetooth
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wtpmonitor.app.data.Area
import com.wtpmonitor.app.data.DataMode
import com.wtpmonitor.app.data.DeviceStatus
import com.wtpmonitor.app.data.PlantCatalog
import com.wtpmonitor.app.data.PumpState
import com.wtpmonitor.app.data.ViewMode
import com.wtpmonitor.app.ui.components.AlarmHistoryDialog
import com.wtpmonitor.app.ui.components.BluetoothPickerDialog
import com.wtpmonitor.app.ui.components.Plant3DView
import com.wtpmonitor.app.ui.components.Schematic2D
import com.wtpmonitor.app.ui.components.SettingsDialog
import com.wtpmonitor.app.ui.components.ShiftScheduleDialog
import com.wtpmonitor.app.ui.theme.WtpColors
import com.wtpmonitor.app.viewmodel.WtpUiState
import kotlinx.coroutines.launch

@Composable
fun WtpMonitorScreen(
    ui: WtpUiState,
    onSetArea: (Area) -> Unit,
    onSetView: (ViewMode) -> Unit,
    onSetTod: (com.wtpmonitor.app.data.TodMode) -> Unit,
    onSelectPump: (String?) -> Unit,
    onSaveConfig: (DataMode, String, String) -> Unit,
    onTestConnections: (String, String) -> Unit,
    onClearTestMsg: () -> Unit,
    onClearAlarms: () -> Unit,
    onRequestBtPick: () -> Unit,
    onConnectBt: (String) -> Unit,
    onDisconnectBt: () -> Unit,
    onRefreshPaired: () -> Unit,
    onRequestBtWifiIp: () -> Unit,
    onSendBtWifi: (String, String) -> Unit,
    onSimulateShift: () -> Unit,
    onResetClock: () -> Unit
) {
    var showSettings by remember { mutableStateOf(false) }
    var showAlarms by remember { mutableStateOf(false) }
    var showShift by remember { mutableStateOf(false) }
    var showBtPicker by remember { mutableStateOf(false) }

    var wifiSsid by remember { mutableStateOf("") }
    var wifiPass by remember { mutableStateOf("") }
    var showWifiPass by remember { mutableStateOf(false) }

    val listState = rememberLazyListState()
    val scope = rememberCoroutineScope()

    val areaKeys = PlantCatalog.keysFor(ui.area)
    val trippedAll = PlantCatalog.ALL_KEYS.filter { ui.pumps[it]?.isActiveTrip == true }
    val runCount = areaKeys.count { ui.pumps[it]?.isActiveRun == true }
    val tripCount = areaKeys.count { ui.pumps[it]?.isActiveTrip == true }
    val stopCount = areaKeys.count { ui.pumps[it]?.isActiveStop == true }

    val modeLabel: String
    val modeDotColor: Color
    when (ui.config.mode) {
        DataMode.DEMO -> {
            modeLabel = "Mode demo"
            modeDotColor = WtpColors.Blue
        }
        DataMode.LIVE -> {
            val statuses = listOf(ui.devUtl, ui.devWwt)
            when {
                statuses.contains(DeviceStatus.ERR) -> {
                    modeLabel = "Live · offline"
                    modeDotColor = WtpColors.Bad
                }
                statuses.contains(DeviceStatus.ON) -> {
                    modeLabel = "Live · terhubung"
                    modeDotColor = WtpColors.Ok
                }
                else -> {
                    modeLabel = "Live · isi IP"
                    modeDotColor = WtpColors.Bad
                }
            }
        }
        DataMode.BT -> {
            val connectedCount = listOf(ui.devUtl, ui.devWwt).count { it == DeviceStatus.ON }
            modeLabel = if (connectedCount > 0) "BT · $connectedCount alat" else "BT · belum terhubung"
            modeDotColor = if (connectedCount > 0) WtpColors.Ok else WtpColors.Bad
        }
    }

    val warnMessage: String = when (ui.config.mode) {
        DataMode.LIVE -> {
            val bad = mutableListOf<String>()
            if (ui.devWwt == DeviceStatus.ERR) bad.add("ESP32 WWT")
            if (ui.devUtl == DeviceStatus.ERR) bad.add("ESP32 Utility")
            when {
                bad.isNotEmpty() -> "${bad.joinToString(" dan ")} tidak terjangkau. Cek WiFi dan IP di Pengaturan."
                ui.devWwt == DeviceStatus.NONE && ui.devUtl == DeviceStatus.NONE -> "Mode Live: isi IP ESP32 di Pengaturan (ketuk tombol mode di kanan atas)."
                else -> ""
            }
        }
        DataMode.BT -> {
            val bad = mutableListOf<String>()
            if (ui.devWwt == DeviceStatus.ERR) bad.add("ESP32 WWT")
            if (ui.devUtl == DeviceStatus.ERR) bad.add("ESP32 Utility")
            if (bad.isNotEmpty()) "${bad.joinToString(" dan ")} tidak mengirim data lewat Bluetooth." else ""
        }
        DataMode.DEMO -> ""
    }

    LazyColumn(
        state = listState,
        modifier = Modifier
            .fillMaxSize()
            .background(WtpColors.Bg)
            .padding(horizontal = 14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Header
        item {
            Spacer(Modifier.height(10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Water Treatment Plant",
                        fontSize = 21.sp,
                        fontWeight = FontWeight.Bold,
                        color = WtpColors.Ink,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "Monitoring & Control System",
                        fontSize = 14.sp,
                        color = WtpColors.Mute
                    )
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box {
                        Surface(
                            shape = CircleShape,
                            color = Color.White,
                            shadowElevation = 2.dp,
                            modifier = Modifier
                                .size(42.dp)
                                .clickable { showAlarms = true }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.Default.Notifications, contentDescription = "Riwayat alarm", tint = WtpColors.Ink)
                            }
                        }
                        if (trippedAll.isNotEmpty()) {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .background(WtpColors.Bad, CircleShape)
                                    .padding(horizontal = 5.dp, vertical = 1.dp)
                            ) {
                                Text(trippedAll.size.toString(), color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(99.dp),
                        color = Color.White,
                        shadowElevation = 2.dp,
                        modifier = Modifier.clickable {
                            onClearTestMsg()
                            showSettings = true
                        }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 13.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(7.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(10.dp)
                                    .background(modeDotColor, CircleShape)
                            )
                            Text(
                                text = modeLabel,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = WtpColors.Ink,
                                maxLines = 1
                            )
                        }
                    }
                }
            }
        }

        // Segmented controls (Area & View)
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                SegmentedBar(
                    options = Area.entries.map { it.label },
                    selectedIndex = Area.entries.indexOf(ui.area),
                    onSelect = { onSetArea(Area.entries[it]) }
                )
                SegmentedBar(
                    options = ViewMode.entries.map { it.label },
                    selectedIndex = ViewMode.entries.indexOf(ui.viewMode),
                    onSelect = { onSetView(ViewMode.entries[it]) }
                )
            }
        }

        // Bluetooth bar + WiFi provisioning card when in Bluetooth mode
        if (ui.config.mode == DataMode.BT) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Button(
                            onClick = {
                                onRequestBtPick()
                                showBtPicker = true
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = WtpColors.Blue)
                        ) {
                            Icon(Icons.Default.Bluetooth, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Cari Bluetooth", fontSize = 13.sp)
                        }
                        OutlinedButton(onClick = onDisconnectBt) {
                            Text("Putuskan", fontSize = 13.sp, color = WtpColors.Off)
                        }
                    }
                    if (ui.btMessage.isNotBlank()) {
                        Text(ui.btMessage, fontSize = 12.5.sp, fontWeight = FontWeight.SemiBold, color = WtpColors.Mute)
                    }
                    if (ui.btLinks.isNotEmpty()) {
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = Color.White,
                            border = BorderStroke(1.dp, WtpColors.Line),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text("WiFi ESP32", fontWeight = FontWeight.Bold, fontSize = 15.sp, color = WtpColors.Ink)
                                ui.btLinks.forEachIndexed { idx, link ->
                                    val title = if (link.areas.isNotEmpty()) link.areas.joinToString(" & ") { it.shortLabel } else link.name.ifBlank { "ESP32 ${idx + 1}" }
                                    val ipText = when {
                                        !link.ip.isNullOrBlank() -> "IP: ${link.ip}"
                                        link.wifiDisconnected -> "WiFi belum terhubung"
                                        else -> "IP belum diterima"
                                    }
                                    val ssidText = if (!link.ssid.isNullOrBlank()) " · ${link.ssid}" else ""
                                    Text("$title — $ipText$ssidText", fontSize = 13.sp, color = WtpColors.Ink)
                                }
                                OutlinedTextField(
                                    value = wifiSsid,
                                    onValueChange = { wifiSsid = it },
                                    label = { Text("Nama WiFi (SSID)") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                OutlinedTextField(
                                    value = wifiPass,
                                    onValueChange = { wifiPass = it },
                                    label = { Text("Password WiFi") },
                                    singleLine = true,
                                    visualTransformation = if (showWifiPass) VisualTransformation.None else PasswordVisualTransformation(),
                                    trailingIcon = {
                                        IconButton(onClick = { showWifiPass = !showWifiPass }) {
                                            Icon(
                                                if (showWifiPass) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                                                contentDescription = "Tampilkan password"
                                            )
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Checkbox(checked = showWifiPass, onCheckedChange = { showWifiPass = it })
                                    Text("Tampilkan password", fontSize = 12.5.sp, color = WtpColors.Mute)
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Button(
                                        onClick = { onSendBtWifi(wifiSsid, wifiPass) },
                                        colors = ButtonDefaults.buttonColors(containerColor = WtpColors.Blue)
                                    ) { Text("Ganti WiFi") }
                                    OutlinedButton(onClick = onRequestBtWifiIp) { Text("Cek IP") }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Trip banner
        if (trippedAll.isNotEmpty()) {
            item {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = WtpColors.BadLight,
                    border = BorderStroke(1.dp, WtpColors.BadBorder),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { showAlarms = true }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 13.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text("TRIP", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = WtpColors.Bad)
                        Text(
                            "Pompa trip: " + trippedAll.joinToString(", ") { "$it (${PlantCatalog.areaOf(it).shortLabel})" },
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = WtpColors.Bad
                        )
                    }
                }
            }
        }

        // Warning banner
        if (warnMessage.isNotBlank()) {
            item {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = WtpColors.WarnLight,
                    border = BorderStroke(1.dp, WtpColors.WarnBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        warnMessage,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = WtpColors.Warn,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp)
                    )
                }
            }
        }

        // Main schematic or native 3D isometric card
        item {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = WtpColors.Card,
                border = BorderStroke(1.dp, WtpColors.Line),
                modifier = Modifier.fillMaxWidth()
            ) {
                if (ui.viewMode == ViewMode.VIEW_2D) {
                    Schematic2D(
                        area = ui.area,
                        pumps = ui.pumps,
                        selectedKey = ui.selectedPumpKey,
                        onSelectPump = { key ->
                            onSelectPump(key)
                            val idx = areaKeys.indexOf(key)
                            if (idx >= 0) {
                                val offset = 4 +
                                    (if (ui.config.mode == DataMode.BT) 1 else 0) +
                                    (if (trippedAll.isNotEmpty()) 1 else 0) +
                                    (if (warnMessage.isNotBlank()) 1 else 0)
                                scope.launch { listState.animateScrollToItem(idx + offset) }
                            }
                        }
                    )
                } else {
                    Plant3DView(
                        area = ui.area,
                        pumps = ui.pumps,
                        todMode = ui.todMode,
                        nowMillis = ui.nowMillis,
                        onTodChange = onSetTod,
                        onOpenShiftSheet = { showShift = true }
                    )
                }
            }
        }

        // Status section header + counts
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 6.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        "Status pompa · ${ui.area.label}",
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold,
                        color = WtpColors.Ink
                    )
                    if (ui.config.mode == DataMode.DEMO) {
                        Text(
                            "Data simulasi (contoh), bukan kondisi pompa asli",
                            fontSize = 11.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = WtpColors.Warn
                        )
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CountTile(runCount, "RUN", WtpColors.Ok, WtpColors.OkLight, Modifier.weight(1f))
                CountTile(tripCount, "TRIP", WtpColors.Bad, WtpColors.BadLight, Modifier.weight(1f))
                CountTile(stopCount, "STOP", WtpColors.Off, WtpColors.OffLight, Modifier.weight(1f))
            }
        }

        // Pump cards
        items(areaKeys, key = { it }) { key ->
            val st = ui.pumps[key] ?: PumpState()
            val meta = PlantCatalog.PUMPS[key]
            PumpStatusCard(
                key = key,
                name = meta?.longName ?: key,
                state = st,
                selected = ui.selectedPumpKey == key,
                onClick = { onSelectPump(key) }
            )
        }

        item { Spacer(Modifier.height(28.dp)) }
    }

    if (showSettings) {
        SettingsDialog(
            config = ui.config,
            testMessage = ui.testResultMessage,
            isTesting = ui.isTesting,
            onTest = onTestConnections,
            onSave = { mode, ipW, ipU ->
                onSaveConfig(mode, ipW, ipU)
                showSettings = false
            },
            onDismiss = { showSettings = false }
        )
    }

    if (showAlarms) {
        AlarmHistoryDialog(
            alarms = ui.alarms,
            onClear = onClearAlarms,
            onDismiss = { showAlarms = false }
        )
    }

    if (showShift) {
        ShiftScheduleDialog(
            area = ui.area,
            nowMillis = ui.nowMillis,
            isSimulated = ui.clockOffsetMillis != 0L,
            onSimulateHandover = onSimulateShift,
            onResetClock = onResetClock,
            onDismiss = { showShift = false }
        )
    }

    if (showBtPicker) {
        BluetoothPickerDialog(
            devices = ui.pairedDevices,
            onSelect = { dev ->
                onConnectBt(dev.address)
                showBtPicker = false
            },
            onRefresh = onRefreshPaired,
            onDismiss = { showBtPicker = false }
        )
    }
}

@Composable
private fun SegmentedBar(
    options: List<String>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        shadowElevation = 2.dp
    ) {
        Row(modifier = Modifier.padding(4.dp)) {
            options.forEachIndexed { idx, label ->
                val active = idx == selectedIndex
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (active) WtpColors.Blue else Color.Transparent)
                        .clickable { onSelect(idx) }
                        .padding(horizontal = 15.dp, vertical = 9.dp)
                ) {
                    Text(
                        text = label,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = if (active) Color.White else WtpColors.Mute,
                        maxLines = 1
                    )
                }
            }
        }
    }
}

@Composable
private fun CountTile(count: Int, label: String, fg: Color, bg: Color, modifier: Modifier = Modifier) {
    Row(
        modifier = modifier
            .background(bg, RoundedCornerShape(14.dp))
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.Bottom,
        horizontalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text(count.toString(), fontSize = 26.sp, fontWeight = FontWeight.Bold, color = fg, lineHeight = 26.sp)
        Text(label, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = fg)
    }
}

@Composable
private fun PumpStatusCard(
    key: String,
    name: String,
    state: PumpState,
    selected: Boolean,
    onClick: () -> Unit
) {
    val borderColor = when {
        selected -> WtpColors.Blue
        state.isActiveTrip -> WtpColors.BadBorder
        else -> WtpColors.Line
    }
    val borderWidth = if (selected || state.isActiveTrip) 2.dp else 1.dp

    val runStatusLabel = if (!state.known) "-" else if (state.run) "RUN" else "STOP"
    val runBg = if (!state.known) WtpColors.OffLight else if (state.run) WtpColors.OkLight else WtpColors.OffLight
    val runFg = if (!state.known) WtpColors.Off else if (state.run) WtpColors.Ok else WtpColors.Off

    val sysLabel = if (!state.known) "-" else if (state.trip) "TRIP" else "AMAN"
    val sysBg = if (!state.known) WtpColors.OffLight else if (state.trip) WtpColors.Bad else WtpColors.OkLight
    val sysFg = if (!state.known) WtpColors.Off else if (state.trip) Color.White else WtpColors.Ok

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = Color.White,
        border = BorderStroke(borderWidth, borderColor),
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(name, fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = WtpColors.Ink)
                Text(key, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = WtpColors.Mute)
            }
            Row(
                modifier = Modifier.padding(top = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                StatusTag(runStatusLabel, runFg, runBg)
                StatusTag(sysLabel, sysFg, sysBg)
            }
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                val activeSlot = when {
                    !state.known -> ""
                    state.trip -> "t"
                    state.run -> "r"
                    else -> "s"
                }
                ReadOnlyCell("STOP", activeSlot == "s", WtpColors.Off, Modifier.weight(1f))
                ReadOnlyCell("RUN", activeSlot == "r", WtpColors.Ok, Modifier.weight(1f))
                ReadOnlyCell("TRIP", activeSlot == "t", WtpColors.Bad, Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun StatusTag(text: String, fg: Color, bg: Color) {
    Box(
        modifier = Modifier
            .background(bg, RoundedCornerShape(8.dp))
            .padding(horizontal = 11.dp, vertical = 4.dp)
    ) {
        Text(text, color = fg, fontSize = 13.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun ReadOnlyCell(label: String, active: Boolean, activeColor: Color, modifier: Modifier = Modifier) {
    Box(
        contentAlignment = Alignment.Center,
        modifier = modifier
            .background(if (active) activeColor else WtpColors.Bg, RoundedCornerShape(10.dp))
            .border(
                width = 1.dp,
                color = if (active) activeColor else WtpColors.Line,
                shape = RoundedCornerShape(10.dp)
            )
            .padding(vertical = 10.dp)
    ) {
        Text(
            text = label,
            fontSize = 13.5.sp,
            fontWeight = FontWeight.SemiBold,
            color = if (active) Color.White else Color(0xFF9AA7BB)
        )
    }
}
