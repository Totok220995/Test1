package com.wtpmonitor.app

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import com.wtpmonitor.app.ui.WtpMonitorScreen
import com.wtpmonitor.app.ui.theme.WtpMonitorTheme
import com.wtpmonitor.app.viewmodel.WtpViewModel

class MainActivity : ComponentActivity() {
    private val viewModel: WtpViewModel by viewModels()

    private val btPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { _ ->
        viewModel.refreshPairedDevices()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        setContent {
            WtpMonitorTheme {
                val ui by viewModel.ui.collectAsState()
                WtpMonitorScreen(
                    ui = ui,
                    onSetArea = viewModel::setArea,
                    onSetView = viewModel::setViewMode,
                    onSetTod = viewModel::setTodMode,
                    onSelectPump = viewModel::selectPump,
                    onSaveConfig = viewModel::saveConfig,
                    onTestConnections = viewModel::testConnections,
                    onClearTestMsg = viewModel::clearTestMessage,
                    onClearAlarms = viewModel::clearAlarms,
                    onRequestBtPick = {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !viewModel.btManager.hasConnectPermission()) {
                            btPermissionLauncher.launch(
                                arrayOf(
                                    Manifest.permission.BLUETOOTH_CONNECT,
                                    Manifest.permission.BLUETOOTH_SCAN
                                )
                            )
                        } else {
                            viewModel.refreshPairedDevices()
                        }
                    },
                    onConnectBt = viewModel::connectBtDevice,
                    onDisconnectBt = viewModel::disconnectAllBt,
                    onRefreshPaired = viewModel::refreshPairedDevices,
                    onRequestBtWifiIp = viewModel::requestBtWifiInfo,
                    onSendBtWifi = viewModel::sendBtWifiConfig,
                    onSimulateShift = viewModel::simulateShiftHandover,
                    onResetClock = viewModel::resetClockToReal
                )
            }
        }
    }
}
