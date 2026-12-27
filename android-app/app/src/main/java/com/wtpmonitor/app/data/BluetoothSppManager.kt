package com.wtpmonitor.app.data

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.BufferedReader
import java.io.IOException
import java.io.InputStreamReader
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

data class PairedBtDevice(
    val name: String,
    val address: String
)

class BluetoothSppManager(
    private val context: Context,
    private val scope: CoroutineScope,
    private val onLineReceived: (linkId: String, line: String) -> Unit,
    private val onLinkOpened: (linkId: String, deviceName: String) -> Unit,
    private val onLinkClosed: (linkId: String, wasManual: Boolean) -> Unit,
    private val onMessage: (String) -> Unit
) {
    private val sppUuid: UUID = UUID.fromString("00001101-0000-1000-8000-00805f9b34fb")

    private class ActiveLink(
        val id: String,
        val socket: BluetoothSocket,
        val job: Job,
        @Volatile var manualClose: Boolean = false
    )

    private val links = ConcurrentHashMap<String, ActiveLink>()

    private fun adapter(): BluetoothAdapter? {
        val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        return manager?.adapter
    }

    fun hasConnectPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.BLUETOOTH_CONNECT
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    fun isBluetoothSupported(): Boolean = adapter() != null

    fun isBluetoothEnabled(): Boolean = adapter()?.isEnabled == true

    @SuppressLint("MissingPermission")
    fun listPairedDevices(): List<PairedBtDevice> {
        if (!hasConnectPermission()) {
            onMessage("Izin Bluetooth diperlukan terlebih dahulu.")
            return emptyList()
        }
        val bt = adapter() ?: run {
            onMessage("Perangkat ini tidak mendukung Bluetooth.")
            return emptyList()
        }
        if (!bt.isEnabled) {
            onMessage("Aktifkan Bluetooth di pengaturan HP dulu.")
            return emptyList()
        }
        return bt.bondedDevices
            ?.map { PairedBtDevice(name = it.name ?: "ESP32", address = it.address) }
            ?.sortedBy { it.name.lowercase() }
            ?: emptyList()
    }

    @SuppressLint("MissingPermission")
    fun connect(address: String) {
        if (!hasConnectPermission()) {
            onMessage("Izin Bluetooth belum diberikan.")
            return
        }
        val bt = adapter() ?: return
        val device: BluetoothDevice = try {
            bt.getRemoteDevice(address)
        } catch (_: Exception) {
            onMessage("Alamat Bluetooth tidak valid.")
            return
        }

        val devName = device.name ?: address
        val linkId = address

        // Close existing link to the same address before reconnecting
        links[linkId]?.let {
            it.manualClose = true
            it.job.cancel()
            try {
                it.socket.close()
            } catch (_: Exception) {
            }
            links.remove(linkId)
        }

        onMessage("Menghubungkan ke $devName…")

        val job = scope.launch(Dispatchers.IO) {
            var socket: BluetoothSocket? = null
            var manualClose = false
            try {
                try {
                    bt.cancelDiscovery()
                } catch (_: Exception) {
                }
                socket = device.createRfcommSocketToServiceRecord(sppUuid)
                socket.connect()

                val active = ActiveLink(linkId, socket, coroutineContext[Job]!!)
                links[linkId] = active

                onLinkOpened(linkId, devName)
                onMessage("Terhubung ke $devName, menunggu data…")

                val reader = BufferedReader(InputStreamReader(socket.inputStream, Charsets.UTF_8))
                while (isActive && !active.manualClose) {
                    val line = reader.readLine() ?: break
                    val trimmed = line.trim()
                    if (trimmed.isNotEmpty()) {
                        onLineReceived(linkId, trimmed)
                    }
                }
                manualClose = active.manualClose
            } catch (_: IOException) {
                manualClose = links[linkId]?.manualClose ?: false
                if (!manualClose) {
                    onMessage("Gagal / terputus dari $devName. Pastikan ESP32 menyala dan sudah di-pairing.")
                }
            } catch (_: Exception) {
                manualClose = links[linkId]?.manualClose ?: false
                if (!manualClose) {
                    onMessage("Koneksi Bluetooth ke $devName bermasalah.")
                }
            } finally {
                try {
                    socket?.close()
                } catch (_: Exception) {
                }
                links.remove(linkId)
                onLinkClosed(linkId, manualClose)
            }
        }

        // Will be replaced once connected if successful
        job.invokeOnCompletion { }
    }

    fun sendToAll(command: String, successMsg: String) {
        if (links.isEmpty()) {
            onMessage("Belum ada ESP32 yang terhubung.")
            return
        }
        scope.launch(Dispatchers.IO) {
            var okCount = 0
            val bytes = command.toByteArray(Charsets.UTF_8)
            for (link in links.values) {
                try {
                    link.socket.outputStream.write(bytes)
                    link.socket.outputStream.flush()
                    okCount++
                } catch (_: Exception) {
                }
            }
            if (okCount > 0) {
                onMessage(successMsg)
            } else {
                onMessage("Gagal mengirim perintah. Sambungkan ulang Bluetooth.")
            }
        }
    }

    fun disconnectAll() {
        val current = links.values.toList()
        links.clear()
        current.forEach { link ->
            link.manualClose = true
            link.job.cancel()
            try {
                link.socket.close()
            } catch (_: Exception) {
            }
        }
    }
}
