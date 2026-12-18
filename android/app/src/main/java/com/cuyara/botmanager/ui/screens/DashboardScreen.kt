package com.cuyara.botmanager.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.cuyara.botmanager.data.model.AppLanguage
import com.cuyara.botmanager.data.model.ConnectionState
import com.cuyara.botmanager.ui.viewmodel.CuyaraUiState

@Composable
fun DashboardScreen(
    state: CuyaraUiState,
    onRefresh: () -> Unit,
    onOpenWhatsApp: () -> Unit,
    onOpenControl: () -> Unit,
) {
    val isId = state.language == AppLanguage.ID
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Column {
                    Text(
                        text = state.botStatus.name,
                        style = MaterialTheme.typography.headlineSmall,
                    )
                    Text(
                        text = statusLabel(state.connectionState, isId),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.secondary,
                    )
                }
                OutlinedButton(onClick = onRefresh) {
                    Text(if (isId) "Segarkan" else "Refresh")
                }
            }
        }

        if (state.isLoading) {
            item { LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) }
        }

        state.errorMessage?.let { err ->
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Text(
                        text = err,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.error,
                        modifier = Modifier.padding(14.dp),
                    )
                }
            }
        }

        if (state.connectionState == ConnectionState.DEMO_MODE) {
            item {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Text(
                        text = if (isId) {
                            "Mode Demo aktif. Angka dan status disimulasikan secara lokal — bukan data server nyata."
                        } else {
                            "Demo Mode is active. Metrics and status are locally simulated — not live server data."
                        },
                        style = MaterialTheme.typography.bodyMedium,
                        modifier = Modifier.padding(16.dp),
                    )
                }
            }
        }

        item {
            Text(
                text = "WA: ${state.botStatus.phoneNumber ?: "—"} · Uptime: ${state.botStatus.uptimeSeconds ?: 0}s · Sync: ${state.metrics.lastSyncedAt ?: "—"}",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                MetricTile(
                    label = if (isId) "Pesan Masuk" else "Incoming",
                    value = state.metrics.incomingMessages?.toString() ?: "—",
                    modifier = Modifier.weight(1f),
                )
                MetricTile(
                    label = if (isId) "Pesan Keluar" else "Outgoing",
                    value = state.metrics.outgoingMessages?.toString() ?: "—",
                    modifier = Modifier.weight(1f),
                )
            }
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                MetricTile(
                    label = if (isId) "Plugin Aktif" else "Active Plugins",
                    value = state.metrics.activePlugins?.toString() ?: "—",
                    modifier = Modifier.weight(1f),
                )
                MetricTile(
                    label = "CPU / RAM",
                    value = if (state.metrics.cpuPercent != null && state.metrics.ramUsedMb != null) {
                        "${state.metrics.cpuPercent}% / ${state.metrics.ramUsedMb.toInt()} MB"
                    } else "—",
                    modifier = Modifier.weight(1f),
                )
            }
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Button(onClick = onOpenControl, modifier = Modifier.weight(1f)) {
                    Text(if (isId) "Kontrol Bot" else "Bot Control")
                }
                OutlinedButton(onClick = onOpenWhatsApp, modifier = Modifier.weight(1f)) {
                    Text(if (isId) "Koneksi WA" else "WhatsApp")
                }
            }
        }

        item {
            Text(
                text = if (isId) "Aktivitas Terbaru" else "Recent Activity",
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.padding(top = 8.dp),
            )
        }

        if (state.logs.isEmpty()) {
            item {
                Text(
                    text = if (isId) "Belum ada aktivitas." else "No recent activity.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        items(state.logs.take(5), key = { it.id }) { entry ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text("${entry.level.name} · ${entry.source}", style = MaterialTheme.typography.labelMedium)
                    Text(entry.message, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

@Composable
private fun MetricTile(label: String, value: String, modifier: Modifier = Modifier) {
    Card(modifier = modifier) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(value, style = MaterialTheme.typography.titleMedium)
        }
    }
}

private fun statusLabel(state: ConnectionState, isId: Boolean): String = when (state) {
    ConnectionState.CONNECTED -> if (isId) "Terhubung ke server" else "Connected to server"
    ConnectionState.DISCONNECTED -> if (isId) "Terputus" else "Disconnected"
    ConnectionState.CONNECTING -> if (isId) "Menghubungkan..." else "Connecting..."
    ConnectionState.ERROR -> if (isId) "Kesalahan koneksi" else "Connection Error"
    ConnectionState.DEMO_MODE -> if (isId) "Mode Demo (Simulasi)" else "Demo Mode (Simulated)"
}
