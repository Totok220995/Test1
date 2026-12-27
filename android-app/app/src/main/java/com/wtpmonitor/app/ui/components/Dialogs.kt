package com.wtpmonitor.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.wtpmonitor.app.data.AlarmEvent
import com.wtpmonitor.app.data.AppConfig
import com.wtpmonitor.app.data.Area
import com.wtpmonitor.app.data.DataMode
import com.wtpmonitor.app.data.PairedBtDevice
import com.wtpmonitor.app.data.ShiftSchedule
import com.wtpmonitor.app.ui.theme.WtpColors
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun SettingsDialog(
    config: AppConfig,
    testMessage: String,
    isTesting: Boolean,
    onTest: (ipWwt: String, ipUtl: String) -> Unit,
    onSave: (mode: DataMode, ipWwt: String, ipUtl: String) -> Unit,
    onDismiss: () -> Unit
) {
    var mode by remember(config) { mutableStateOf(config.mode) }
    var ipWwt by remember(config) { mutableStateOf(config.ipWwt) }
    var ipUtl by remember(config) { mutableStateOf(config.ipUtl) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Pengaturan", fontWeight = FontWeight.Bold, color = WtpColors.Ink) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Mode data", fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = WtpColors.Ink)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(WtpColors.Bg, RoundedCornerShape(12.dp))
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    DataMode.entries.forEach { m ->
                        val active = mode == m
                        Box(
                            contentAlignment = Alignment.Center,
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (active) WtpColors.Blue else Color.Transparent)
                                .clickable { mode = m }
                                .padding(vertical = 8.dp)
                        ) {
                            Text(
                                text = m.label,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = if (active) Color.White else WtpColors.Mute
                            )
                        }
                    }
                }

                OutlinedTextField(
                    value = ipWwt,
                    onValueChange = { ipWwt = it },
                    label = { Text("IP ESP32 WWT (port 8080)") },
                    placeholder = { Text("192.168.1.21") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = ipUtl,
                    onValueChange = { ipUtl = it },
                    label = { Text("IP ESP32 Utility (port 8081)") },
                    placeholder = { Text("192.168.1.20") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                if (testMessage.isNotBlank()) {
                    Text(testMessage, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = WtpColors.Ink)
                }

                Text(
                    text = "Mode Demo menampilkan data contoh. Mode WiFi membaca http://IP-ESP32/data dalam satu jaringan WiFi. Mode Bluetooth terhubung langsung via Bluetooth Klasik (SPP) ke ESP32.",
                    fontSize = 11.5.sp,
                    color = WtpColors.Mute,
                    lineHeight = 16.sp
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onSave(mode, ipWwt, ipUtl) },
                colors = ButtonDefaults.buttonColors(containerColor = WtpColors.Blue)
            ) {
                Text("Simpan")
            }
        },
        dismissButton = {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(
                    enabled = !isTesting,
                    onClick = { onTest(ipWwt, ipUtl) }
                ) {
                    Text("Tes")
                }
                TextButton(onClick = onDismiss) {
                    Text("Tutup", color = WtpColors.Mute)
                }
            }
        }
    )
}

@Composable
fun AlarmHistoryDialog(
    alarms: List<AlarmEvent>,
    onClear: () -> Unit,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Riwayat alarm", fontWeight = FontWeight.Bold, color = WtpColors.Ink) },
        text = {
            Column {
                if (alarms.isEmpty()) {
                    Text("Belum ada kejadian.", color = WtpColors.Mute, fontSize = 13.sp)
                } else {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(WtpColors.BlueLight, RoundedCornerShape(8.dp))
                            .padding(horizontal = 8.dp, vertical = 6.dp)
                    ) {
                        Text("Waktu", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = WtpColors.Blue, modifier = Modifier.weight(1.2f))
                        Text("Pompa", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = WtpColors.Blue, modifier = Modifier.weight(1.3f))
                        Text("Kejadian", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = WtpColors.Blue, modifier = Modifier.weight(0.9f))
                    }
                    LazyColumn(modifier = Modifier.heightIn(max = 280.dp)) {
                        items(alarms) { ev ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 8.dp, vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(ev.timestamp, fontSize = 10.5.sp, color = WtpColors.Mute, modifier = Modifier.weight(1.2f))
                                Text(ev.pumpLabel, fontSize = 11.sp, color = WtpColors.Ink, modifier = Modifier.weight(1.3f))
                                Text(
                                    ev.event,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = if (ev.event.contains("TRIP")) WtpColors.Bad else WtpColors.Ok,
                                    modifier = Modifier.weight(0.9f)
                                )
                            }
                            HorizontalDivider(color = WtpColors.Line)
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
                Text("Riwayat hanya dicatat di mode WiFi / Bluetooth.", fontSize = 11.sp, color = WtpColors.Mute)
            }
        },
        confirmButton = {
            Button(
                onClick = onDismiss,
                colors = ButtonDefaults.buttonColors(containerColor = WtpColors.Blue)
            ) { Text("Tutup") }
        },
        dismissButton = {
            TextButton(onClick = onClear) {
                Text("Hapus riwayat", color = WtpColors.Bad)
            }
        }
    )
}

@Composable
fun BluetoothPickerDialog(
    devices: List<PairedBtDevice>,
    onSelect: (PairedBtDevice) -> Unit,
    onRefresh: () -> Unit,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Pilih ESP32 (Bluetooth)", fontWeight = FontWeight.Bold, color = WtpColors.Ink) },
        text = {
            if (devices.isEmpty()) {
                Text(
                    "Belum ada perangkat Bluetooth yang di-pairing. Pairing ESP32 terlebih dahulu di Pengaturan Bluetooth HP.",
                    fontSize = 13.sp,
                    color = WtpColors.Mute
                )
            } else {
                LazyColumn(modifier = Modifier.heightIn(max = 260.dp)) {
                    items(devices) { dev ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onSelect(dev) }
                                .padding(vertical = 10.dp, horizontal = 4.dp)
                        ) {
                            Text(dev.name, fontWeight = FontWeight.SemiBold, fontSize = 14.sp, color = WtpColors.Ink)
                            Text(dev.address, fontSize = 11.5.sp, color = WtpColors.Mute)
                        }
                        HorizontalDivider(color = WtpColors.Line)
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onRefresh) {
                Text("Muat ulang", color = WtpColors.Blue)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Tutup", color = WtpColors.Mute)
            }
        }
    )
}

@Composable
fun ShiftScheduleDialog(
    area: Area,
    nowMillis: Long,
    isSimulated: Boolean,
    onSimulateHandover: () -> Unit,
    onResetClock: () -> Unit,
    onDismiss: () -> Unit
) {
    val dn = ShiftSchedule.dayNumber(nowMillis)
    val cur = ShiftSchedule.dutyAt(area, nowMillis)
    val nextB = ShiftSchedule.nextBoundary(nowMillis)
    val nextDuty = ShiftSchedule.dutyAt(area, nextB + 1000L)
    val dateText = remember(nowMillis / 60000L) {
        SimpleDateFormat("EEEE, d MMMM yyyy", Locale("id", "ID")).format(Date(nowMillis))
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Operator ${area.shortLabel}", fontWeight = FontWeight.Bold, color = WtpColors.Ink) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "$dateText · ${ShiftSchedule.formatClock(nowMillis)}${if (isSimulated) " (simulasi)" else ""}",
                    fontSize = 12.sp,
                    color = WtpColors.Mute
                )

                Row(modifier = Modifier.fillMaxWidth().padding(top = 4.dp)) {
                    Text("Nama", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = WtpColors.Mute, modifier = Modifier.weight(1.2f))
                    Text("Hari ini", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = WtpColors.Mute, modifier = Modifier.weight(1f))
                    Text("Besok", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = WtpColors.Mute, modifier = Modifier.weight(1f))
                }
                HorizontalDivider(color = WtpColors.Line)

                ShiftSchedule.crewFor(area).forEach { member ->
                    val today = ShiftSchedule.shiftOf(member.offset, dn)
                    val tomorrow = ShiftSchedule.shiftOf(member.offset, dn + 1)
                    val isNow = member.name == cur.name
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(if (isNow) WtpColors.OkLight else Color.Transparent, RoundedCornerShape(6.dp))
                            .padding(vertical = 5.dp, horizontal = 4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            member.name,
                            fontSize = 13.sp,
                            fontWeight = if (isNow) FontWeight.Bold else FontWeight.Medium,
                            color = WtpColors.Ink,
                            modifier = Modifier.weight(1.2f)
                        )
                        Box(modifier = Modifier.weight(1f)) {
                            ShiftTag(today.label, Color(today.colorHex))
                        }
                        Box(modifier = Modifier.weight(1f)) {
                            ShiftTag(tomorrow.label, Color(tomorrow.colorHex))
                        }
                    }
                }

                Spacer(Modifier.height(4.dp))
                Text(
                    "Tukar shift berikutnya dalam ${ShiftSchedule.formatCountdown(nextB - nowMillis)} → ${nextDuty.name}",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    color = WtpColors.Ink
                )
                Text(
                    "Shift 1 07:00–14:30 · Shift 2 14:30–22:00 · Shift 3 22:00–07:00.",
                    fontSize = 11.sp,
                    color = WtpColors.Mute
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = onSimulateHandover) {
                        Text("Uji tukar shift", fontSize = 12.sp)
                    }
                    if (isSimulated) {
                        Spacer(Modifier.width(4.dp))
                        TextButton(onClick = onResetClock) {
                            Text("Jam asli", fontSize = 12.sp)
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = onDismiss,
                colors = ButtonDefaults.buttonColors(containerColor = WtpColors.Blue)
            ) { Text("Tutup") }
        }
    )
}

@Composable
private fun ShiftTag(text: String, color: Color) {
    Box(
        modifier = Modifier
            .background(color, RoundedCornerShape(8.dp))
            .padding(horizontal = 8.dp, vertical = 2.dp)
    ) {
        Text(text, color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
    }
}
