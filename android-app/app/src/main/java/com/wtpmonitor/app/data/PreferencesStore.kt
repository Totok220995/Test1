package com.wtpmonitor.app.data

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

class PreferencesStore(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences("wtp_monitor_prefs", Context.MODE_PRIVATE)

    fun loadConfig(): AppConfig {
        val modeCode = prefs.getString("mode", DataMode.DEMO.code) ?: DataMode.DEMO.code
        val mode = DataMode.entries.firstOrNull { it.code == modeCode } ?: DataMode.DEMO
        return AppConfig(
            mode = mode,
            ipUtl = prefs.getString("ip_utl", "") ?: "",
            ipWwt = prefs.getString("ip_wwt", "") ?: "",
            intervalSec = prefs.getInt("interval_sec", 1).coerceAtLeast(1)
        )
    }

    fun saveConfig(config: AppConfig) {
        prefs.edit()
            .putString("mode", config.mode.code)
            .putString("ip_utl", config.ipUtl)
            .putString("ip_wwt", config.ipWwt)
            .putInt("interval_sec", config.intervalSec.coerceAtLeast(1))
            .apply()
    }

    fun loadArea(): Area {
        val code = prefs.getString("area", Area.WWT.code)
        return Area.entries.firstOrNull { it.code == code } ?: Area.WWT
    }

    fun saveArea(area: Area) {
        prefs.edit().putString("area", area.code).apply()
    }

    fun loadTodMode(): TodMode {
        val code = prefs.getString("tod", TodMode.AUTO.code)
        return TodMode.entries.firstOrNull { it.code == code } ?: TodMode.AUTO
    }

    fun saveTodMode(mode: TodMode) {
        prefs.edit().putString("tod", mode.code).apply()
    }

    fun loadAlarms(): List<AlarmEvent> {
        val raw = prefs.getString("alarms", "[]") ?: "[]"
        return try {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    add(
                        AlarmEvent(
                            timestamp = obj.optString("t", ""),
                            pumpLabel = obj.optString("k", ""),
                            event = obj.optString("e", "")
                        )
                    )
                }
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun saveAlarms(alarms: List<AlarmEvent>) {
        val arr = JSONArray()
        alarms.take(200).forEach { ev ->
            arr.put(
                JSONObject()
                    .put("t", ev.timestamp)
                    .put("k", ev.pumpLabel)
                    .put("e", ev.event)
            )
        }
        prefs.edit().putString("alarms", arr.toString()).apply()
    }
}
