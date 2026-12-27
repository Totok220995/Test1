package com.wtpmonitor.app.data

enum class Area(val code: String, val label: String, val shortLabel: String) {
    WWT("wwt", "Area WWT", "WWT"),
    UTL("utl", "Area Utility", "Utility")
}

enum class ViewMode(val label: String) {
    VIEW_2D("2D"),
    VIEW_3D("3D")
}

enum class DataMode(val code: String, val label: String) {
    DEMO("demo", "Demo"),
    LIVE("live", "WiFi"),
    BT("bt", "Bluetooth")
}

enum class DeviceStatus {
    NONE, ON, ERR
}

enum class TodMode(val code: String, val label: String) {
    AUTO("auto", "Otomatis"),
    PAGI("pagi", "Pagi"),
    SIANG("siang", "Siang"),
    SORE("sore", "Sore"),
    MALAM("malam", "Malam")
}

data class PumpMeta(
    val key: String,
    val shortName: String,
    val longName: String,
    val area: Area
)

data class PumpState(
    val run: Boolean = false,
    val trip: Boolean = false,
    val known: Boolean = false
) {
    val isActiveRun: Boolean get() = known && run && !trip
    val isActiveTrip: Boolean get() = known && trip
    val isActiveStop: Boolean get() = known && !run && !trip
}

data class AlarmEvent(
    val timestamp: String,
    val pumpLabel: String,
    val event: String
)

data class AppConfig(
    val mode: DataMode = DataMode.DEMO,
    val ipUtl: String = "",
    val ipWwt: String = "",
    val intervalSec: Int = 1
)

data class BtLinkInfo(
    val id: String,
    val name: String,
    val areas: Set<Area> = emptySet(),
    val ip: String? = null,
    val ssid: String? = null,
    val wifiDisconnected: Boolean = false
)

object PlantCatalog {
    val UTL_KEYS = listOf("SUM1", "SUM2", "SUM3", "SUM4", "DIS1", "DIS2", "UV1", "UV2")
    val WWT_KEYS = listOf("INF1", "INF2", "PIT1", "PIT2", "SEC1", "SEC2")
    val ALL_KEYS = UTL_KEYS + WWT_KEYS

    val PUMPS: Map<String, PumpMeta> = mapOf(
        "SUM1" to PumpMeta("SUM1", "Sumur 1", "Pompa Sumur 1", Area.UTL),
        "SUM2" to PumpMeta("SUM2", "Sumur 2", "Pompa Sumur 2", Area.UTL),
        "SUM3" to PumpMeta("SUM3", "Sumur 3", "Pompa Sumur 3", Area.UTL),
        "SUM4" to PumpMeta("SUM4", "Sumur 4", "Pompa Sumur 4", Area.UTL),
        "DIS1" to PumpMeta("DIS1", "Pompa A Distribusi", "Pompa A Distribusi", Area.UTL),
        "DIS2" to PumpMeta("DIS2", "Pompa B Distribusi", "Pompa B Distribusi", Area.UTL),
        "UV1" to PumpMeta("UV1", "Pompa WTP UV 1", "Pompa WTP UV 1", Area.UTL),
        "UV2" to PumpMeta("UV2", "Pompa WTP UV 2", "Pompa WTP UV 2", Area.UTL),
        "INF1" to PumpMeta("INF1", "Pompa INF1", "Pompa Influent 1", Area.WWT),
        "INF2" to PumpMeta("INF2", "Pompa INF2", "Pompa Influent 2", Area.WWT),
        "PIT1" to PumpMeta("PIT1", "Pompa PIT 1", "Pompa Pump Pit 1", Area.WWT),
        "PIT2" to PumpMeta("PIT2", "Pompa PIT 2", "Pompa Pump Pit 2", Area.WWT),
        "SEC1" to PumpMeta("SEC1", "Pompa SEC1", "Pompa Secondary 1 (RAS)", Area.WWT),
        "SEC2" to PumpMeta("SEC2", "Pompa SEC2", "Pompa Secondary 2 (RAS)", Area.WWT)
    )

    fun areaOf(key: String): Area = if (key in WWT_KEYS) Area.WWT else Area.UTL

    fun keysFor(area: Area): List<String> = if (area == Area.WWT) WWT_KEYS else UTL_KEYS

    fun demoStates(): Map<String, PumpState> = mapOf(
        "SUM1" to PumpState(run = true, trip = false, known = true),
        "SUM2" to PumpState(run = true, trip = false, known = true),
        "SUM3" to PumpState(run = false, trip = false, known = true),
        "SUM4" to PumpState(run = false, trip = true, known = true),
        "DIS1" to PumpState(run = true, trip = false, known = true),
        "DIS2" to PumpState(run = false, trip = false, known = true),
        "UV1" to PumpState(run = true, trip = false, known = true),
        "UV2" to PumpState(run = false, trip = false, known = true),
        "INF1" to PumpState(run = true, trip = false, known = true),
        "INF2" to PumpState(run = false, trip = false, known = true),
        "PIT1" to PumpState(run = true, trip = false, known = true),
        "PIT2" to PumpState(run = false, trip = false, known = true),
        "SEC1" to PumpState(run = true, trip = false, known = true),
        "SEC2" to PumpState(run = false, trip = false, known = true)
    )

    fun unknownStates(): Map<String, PumpState> = ALL_KEYS.associateWith { PumpState() }

    fun cleanHost(raw: String): String =
        raw.trim()
            .replace(Regex("^https?://", RegexOption.IGNORE_CASE), "")
            .replace(Regex("/.*$"), "")
}
