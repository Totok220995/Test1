package com.wtpmonitor.app.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL

object Esp32Network {

    data class FetchResult(
        val states: Map<String, PumpState>,
        val rawCount: Int
    )

    suspend fun fetchData(hostOrIp: String): FetchResult = withContext(Dispatchers.IO) {
        val clean = PlantCatalog.cleanHost(hostOrIp)
        require(clean.isNotBlank()) { "IP kosong" }
        val url = URL("http://$clean/data")
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 2500
            readTimeout = 2500
            useCaches = false
            setRequestProperty("Cache-Control", "no-store")
        }
        try {
            val code = conn.responseCode
            if (code !in 200..299) {
                throw IllegalStateException("HTTP $code")
            }
            val body = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
            val json = JSONObject(body)
            val arr = json.optJSONArray("pumps")
                ?: throw IllegalStateException("Format JSON tidak valid")

            val result = mutableMapOf<String, PumpState>()
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                val key = item.optString("k", "").trim().uppercase()
                if (key in PlantCatalog.PUMPS) {
                    val run = item.optInt("run", 0) != 0
                    val trip = item.optInt("trip", 0) != 0
                    result[key] = PumpState(run = run, trip = trip, known = true)
                }
            }
            FetchResult(result, arr.length())
        } finally {
            conn.disconnect()
        }
    }
}
