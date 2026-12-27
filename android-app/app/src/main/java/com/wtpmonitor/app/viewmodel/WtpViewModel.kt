package com.wtpmonitor.app.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.wtpmonitor.app.data.AlarmEvent
import com.wtpmonitor.app.data.AppConfig
import com.wtpmonitor.app.data.Area
import com.wtpmonitor.app.data.BluetoothSppManager
import com.wtpmonitor.app.data.BtLinkInfo
import com.wtpmonitor.app.data.DataMode
import com.wtpmonitor.app.data.DeviceStatus
import com.wtpmonitor.app.data.Esp32Network
import com.wtpmonitor.app.data.PairedBtDevice
import com.wtpmonitor.app.data.PlantCatalog
import com.wtpmonitor.app.data.PreferencesStore
import com.wtpmonitor.app.data.PumpState
import com.wtpmonitor.app.data.ShiftSchedule
import com.wtpmonitor.app.data.TodMode
import com.wtpmonitor.app.data.ViewMode
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class WtpUiState(
    val config: AppConfig = AppConfig(),
    val area: Area = Area.WWT,
    val viewMode: ViewMode = ViewMode.VIEW_2D,
    val todMode: TodMode = TodMode.AUTO,
    val pumps: Map<String, PumpState> = PlantCatalog.demoStates(),
    val devUtl: DeviceStatus = DeviceStatus.NONE,
    val devWwt: DeviceStatus = DeviceStatus.NONE,
    val selectedPumpKey: String? = null,
    val alarms: List<AlarmEvent> = emptyList(),
    val btMessage: String = "",
    val btLinks: List<BtLinkInfo> = emptyList(),
    val pairedDevices: List<PairedBtDevice> = emptyList(),
    val clockOffsetMillis: Long = 0L,
    val nowMillis: Long = System.currentTimeMillis(),
    val testResultMessage: String = "",
    val isTesting: Boolean = false
)

class WtpViewModel(application: Application) : AndroidViewModel(application) {
    private val store = PreferencesStore(application)
    private val _ui = MutableStateFlow(
        WtpUiState(
            config = store.loadConfig(),
            area = store.loadArea(),
            todMode = store.loadTodMode(),
            alarms = store.loadAlarms()
        )
    )
    val ui: StateFlow<WtpUiState> = _ui.asStateFlow()

    private val prevTrip = mutableMapOf<String, Boolean>()
    private val btSeenMillis = mutableMapOf<Area, Long>()
    private val btLinkMap = mutableMapOf<String, BtLinkInfo>()
    private var pollingJob: Job? = null

    private val pumpLineRegex = Regex("""(?:^|\|)(SUM[1-4]|DIS[12]|UV[12]|INF[12]|PIT[12]|SEC[12]):([01]):([01])(?=\||\s*$)""")
    private val ipRegex = Regex("""IP:\s*(\d+\.\d+\.\d+\.\d+)""")
    private val ssidRegex = Regex("""SSID:\s*([^|]*)""")

    private val timeFormat = SimpleDateFormat("dd/MM/yyyy HH:mm:ss", Locale("id", "ID"))

    val btManager = BluetoothSppManager(
        context = application,
        scope = viewModelScope,
        onLineReceived = { id, line -> handleBtLine(id, line) },
        onLinkOpened = { id, name ->
            viewModelScope.launch {
                btLinkMap[id] = BtLinkInfo(id = id, name = name)
                syncBtLinks()
            }
        },
        onLinkClosed = { id, wasManual ->
            viewModelScope.launch {
                val removed = btLinkMap.remove(id)
                syncBtLinks()
                if (!wasManual && _ui.value.config.mode == DataMode.BT) {
                    removed?.areas?.forEach { markBtLost(it) }
                    _ui.update { it.copy(btMessage = "Sambungan Bluetooth terputus. Tekan Cari Bluetooth lagi.") }
                }
            }
        },
        onMessage = { msg ->
            viewModelScope.launch { _ui.update { it.copy(btMessage = msg) } }
        }
    )

    init {
        startModeLoop()
        // 1-second clock & Bluetooth watchdog ticker
        viewModelScope.launch {
            while (isActive) {
                val realNow = System.currentTimeMillis()
                _ui.update { it.copy(nowMillis = realNow + it.clockOffsetMillis) }
                if (_ui.value.config.mode == DataMode.BT) {
                    listOf(Area.UTL, Area.WWT).forEach { area ->
                        val last = btSeenMillis[area] ?: 0L
                        if (last > 0L && realNow - last > 6000L) {
                            markBtLost(area)
                        }
                    }
                }
                delay(1000L)
            }
        }
    }

    fun setArea(area: Area) {
        store.saveArea(area)
        _ui.update { it.copy(area = area, selectedPumpKey = null) }
    }

    fun setViewMode(mode: ViewMode) {
        _ui.update { it.copy(viewMode = mode) }
    }

    fun setTodMode(mode: TodMode) {
        store.saveTodMode(mode)
        _ui.update { it.copy(todMode = mode) }
    }

    fun selectPump(key: String?) {
        _ui.update { it.copy(selectedPumpKey = key) }
    }

    fun saveConfig(mode: DataMode, ipWwtRaw: String, ipUtlRaw: String) {
        val next = AppConfig(
            mode = mode,
            ipWwt = PlantCatalog.cleanHost(ipWwtRaw),
            ipUtl = PlantCatalog.cleanHost(ipUtlRaw),
            intervalSec = _ui.value.config.intervalSec
        )
        store.saveConfig(next)
        _ui.update { it.copy(config = next, testResultMessage = "") }
        startModeLoop()
    }

    fun testConnections(ipWwtRaw: String, ipUtlRaw: String) {
        viewModelScope.launch {
            _ui.update { it.copy(isTesting = true, testResultMessage = "Menguji…") }
            val parts = mutableListOf<String>()
            for ((label, raw) in listOf("WWT" to ipWwtRaw, "Utility" to ipUtlRaw)) {
                val ip = PlantCatalog.cleanHost(raw)
                if (ip.isBlank()) {
                    parts.add("$label: IP kosong")
                    continue
                }
                try {
                    val res = Esp32Network.fetchData(ip)
                    parts.add("$label: berhasil (${res.rawCount} pompa)")
                } catch (_: Exception) {
                    parts.add("$label: GAGAL")
                }
            }
            _ui.update {
                it.copy(
                    isTesting = false,
                    testResultMessage = parts.joinToString("  |  ")
                )
            }
        }
    }

    fun clearTestMessage() {
        _ui.update { it.copy(testResultMessage = "") }
    }

    fun clearAlarms() {
        store.saveAlarms(emptyList())
        _ui.update { it.copy(alarms = emptyList()) }
    }

    fun refreshPairedDevices() {
        val list = btManager.listPairedDevices()
        _ui.update { it.copy(pairedDevices = list) }
    }

    fun connectBtDevice(address: String) {
        btManager.connect(address)
    }

    fun disconnectAllBt() {
        btManager.disconnectAll()
        btLinkMap.clear()
        btSeenMillis.clear()
        syncBtLinks()
        _ui.update {
            it.copy(
                pumps = PlantCatalog.unknownStates(),
                devUtl = DeviceStatus.NONE,
                devWwt = DeviceStatus.NONE,
                btMessage = "Bluetooth diputus."
            )
        }
    }

    fun requestBtWifiInfo() {
        btManager.sendToAll("GETWIFI\n", "Meminta IP…")
    }

    fun sendBtWifiConfig(ssid: String, pass: String) {
        val cleanSsid = ssid.trim()
        if (cleanSsid.isEmpty() || cleanSsid.contains('|')) {
            _ui.update { it.copy(btMessage = "Isi nama WiFi dulu (tanpa tanda |).") }
            return
        }
        btLinkMap.keys.forEach { id ->
            val old = btLinkMap[id] ?: return@forEach
            btLinkMap[id] = old.copy(ip = null, ssid = cleanSsid, wifiDisconnected = false)
        }
        syncBtLinks()
        btManager.sendToAll(
            "WIFI:$cleanSsid|${pass.trim()}\n",
            "WiFi baru dikirim. Tunggu beberapa detik sampai IP muncul."
        )
    }

    fun simulateShiftHandover() {
        val realNow = System.currentTimeMillis()
        val nextB = ShiftSchedule.nextBoundary(realNow)
        // Jump to 20 seconds before the shift change for smooth preview
        val target = nextB - 20_000L
        _ui.update { it.copy(clockOffsetMillis = target - realNow, nowMillis = target) }
    }

    fun resetClockToReal() {
        val realNow = System.currentTimeMillis()
        _ui.update { it.copy(clockOffsetMillis = 0L, nowMillis = realNow) }
    }

    private fun startModeLoop() {
        pollingJob?.cancel()
        prevTrip.clear()

        val cfg = _ui.value.config
        if (cfg.mode != DataMode.BT) {
            btManager.disconnectAll()
            btLinkMap.clear()
            btSeenMillis.clear()
            syncBtLinks()
        }

        when (cfg.mode) {
            DataMode.DEMO -> {
                _ui.update {
                    it.copy(
                        pumps = PlantCatalog.demoStates(),
                        devUtl = DeviceStatus.NONE,
                        devWwt = DeviceStatus.NONE,
                        btMessage = ""
                    )
                }
            }

            DataMode.BT -> {
                _ui.update {
                    it.copy(
                        pumps = PlantCatalog.unknownStates(),
                        devUtl = DeviceStatus.NONE,
                        devWwt = DeviceStatus.NONE,
                        btMessage = "Tekan Cari Bluetooth, lalu pilih ESP32."
                    )
                }
            }

            DataMode.LIVE -> {
                pollingJob = viewModelScope.launch {
                    while (isActive) {
                        pollWifiOnce()
                        delay((cfg.intervalSec.coerceAtLeast(1) * 1000L))
                    }
                }
            }
        }
    }

    private suspend fun pollWifiOnce() {
        val cfg = _ui.value.config
        val utlDef = viewModelScope.async {
            if (cfg.ipUtl.isBlank()) Pair(DeviceStatus.NONE, null)
            else try {
                Pair(DeviceStatus.ON, Esp32Network.fetchData(cfg.ipUtl).states)
            } catch (_: Exception) {
                Pair(DeviceStatus.ERR, null)
            }
        }
        val wwtDef = viewModelScope.async {
            if (cfg.ipWwt.isBlank()) Pair(DeviceStatus.NONE, null)
            else try {
                Pair(DeviceStatus.ON, Esp32Network.fetchData(cfg.ipWwt).states)
            } catch (_: Exception) {
                Pair(DeviceStatus.ERR, null)
            }
        }

        val (utlStatus, utlStates) = utlDef.await()
        val (wwtStatus, wwtStates) = wwtDef.await()

        val merged = _ui.value.pumps.toMutableMap()
        PlantCatalog.UTL_KEYS.forEach { k ->
            merged[k] = utlStates?.get(k) ?: PumpState(known = false)
        }
        PlantCatalog.WWT_KEYS.forEach { k ->
            merged[k] = wwtStates?.get(k) ?: PumpState(known = false)
        }

        applyStatesAndCheckAlarms(merged, utlStatus, wwtStatus)
    }

    private fun handleBtLine(linkId: String, line: String) {
        if (_ui.value.config.mode != DataMode.BT) return

        viewModelScope.launch {
            if (line.contains("WIFI") || line.contains("SSID")) {
                val ipMatch = ipRegex.find(line)?.groupValues?.get(1)
                val ssidMatch = ssidRegex.find(line)?.groupValues?.get(1)?.trim()
                val disconnected = line.contains("BELUM TERHUBUNG")
                val old = btLinkMap[linkId]
                if (old != null) {
                    btLinkMap[linkId] = old.copy(
                        ip = if (ipMatch != null) ipMatch else if (disconnected) "" else old.ip,
                        ssid = ssidMatch ?: old.ssid,
                        wifiDisconnected = disconnected
                    )
                    if (ipMatch != null) {
                        var cfg = _ui.value.config
                        old.areas.forEach { a ->
                            cfg = if (a == Area.WWT) cfg.copy(ipWwt = ipMatch) else cfg.copy(ipUtl = ipMatch)
                        }
                        store.saveConfig(cfg)
                        _ui.update { it.copy(config = cfg) }
                    }
                    syncBtLinks()
                }
                return@launch
            }

            val matches = pumpLineRegex.findAll(line).toList()
            if (matches.isEmpty()) return@launch

            val updatedPumps = _ui.value.pumps.toMutableMap()
            var utlStatus = _ui.value.devUtl
            var wwtStatus = _ui.value.devWwt
            val old = btLinkMap[linkId]
            val areas = (old?.areas ?: emptySet()).toMutableSet()
            val now = System.currentTimeMillis()

            for (m in matches) {
                val key = m.groupValues[1]
                val run = m.groupValues[2] == "1"
                val trip = m.groupValues[3] == "1"
                val area = PlantCatalog.areaOf(key)
                updatedPumps[key] = PumpState(run = run, trip = trip, known = true)
                btSeenMillis[area] = now
                areas.add(area)
                if (area == Area.WWT) wwtStatus = DeviceStatus.ON else utlStatus = DeviceStatus.ON
            }

            if (old != null) {
                btLinkMap[linkId] = old.copy(areas = areas)
                syncBtLinks()
            }

            val receivedLabels = btLinkMap.values
                .flatMap { it.areas }
                .distinct()
                .joinToString(" dan ") { it.shortLabel }

            applyStatesAndCheckAlarms(updatedPumps, utlStatus, wwtStatus)
            if (receivedLabels.isNotBlank()) {
                _ui.update { it.copy(btMessage = "Menerima data: $receivedLabels") }
            }
        }
    }

    private fun markBtLost(area: Area) {
        btSeenMillis[area] = 0L
        val updated = _ui.value.pumps.toMutableMap()
        PlantCatalog.keysFor(area).forEach { k ->
            updated[k] = PumpState(known = false)
        }
        val utlStatus = if (area == Area.UTL) DeviceStatus.ERR else _ui.value.devUtl
        val wwtStatus = if (area == Area.WWT) DeviceStatus.ERR else _ui.value.devWwt
        _ui.update { it.copy(pumps = updated, devUtl = utlStatus, devWwt = wwtStatus) }
    }

    private fun syncBtLinks() {
        _ui.update { it.copy(btLinks = btLinkMap.values.toList()) }
    }

    private fun applyStatesAndCheckAlarms(
        nextPumps: Map<String, PumpState>,
        utlStatus: DeviceStatus,
        wwtStatus: DeviceStatus
    ) {
        val currentMode = _ui.value.config.mode
        var nextAlarms = _ui.value.alarms

        if (currentMode != DataMode.DEMO) {
            val newEvents = mutableListOf<AlarmEvent>()
            val ts = timeFormat.format(Date())
            PlantCatalog.ALL_KEYS.forEach { key ->
                val state = nextPumps[key] ?: return@forEach
                if (!state.known) return@forEach
                val wasTrip = prevTrip[key]
                val meta = PlantCatalog.PUMPS[key]
                val label = if (meta != null) "${meta.longName} (${meta.area.shortLabel})" else key
                if ((wasTrip == null || !wasTrip) && state.trip) {
                    newEvents.add(AlarmEvent(ts, label, "TRIP"))
                } else if (wasTrip == true && !state.trip) {
                    newEvents.add(AlarmEvent(ts, label, "Kembali AMAN"))
                }
                prevTrip[key] = state.trip
            }
            if (newEvents.isNotEmpty()) {
                nextAlarms = (newEvents + nextAlarms).take(200)
                store.saveAlarms(nextAlarms)
            }
        }

        _ui.update {
            it.copy(
                pumps = nextPumps,
                devUtl = utlStatus,
                devWwt = wwtStatus,
                alarms = nextAlarms
            )
        }
    }

    override fun onCleared() {
        super.onCleared()
        pollingJob?.cancel()
        btManager.disconnectAll()
    }
}
