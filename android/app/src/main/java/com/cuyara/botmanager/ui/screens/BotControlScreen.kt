package com.cuyara.botmanager.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.cuyara.botmanager.data.model.AppLanguage
import com.cuyara.botmanager.ui.viewmodel.CuyaraUiState

@Composable
fun BotControlScreen(
    state: CuyaraUiState,
    onAction: (String) -> Unit,
    onOpenWhatsApp: () -> Unit,
) {
    val isId = state.language == AppLanguage.ID
    var pendingConfirm by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(if (isId) "Kontrol Bot" else "Bot Control", style = MaterialTheme.typography.headlineSmall)

        if (state.isActionRunning) {
            LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("${if (isId) "Status Proses" else "Process State"}: ${state.botStatus.processState.name}")
                Text("WhatsApp: ${state.botStatus.whatsappState.name}")
                Text("Runtime: Node ${state.botStatus.nodeVersion ?: "—"}")
                Text("Prefix: ${state.botStatus.prefix ?: "—"} · Mode: ${state.botStatus.mode ?: "—"}")
                Text("Uptime: ${state.botStatus.uptimeSeconds ?: 0}s")
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(
                onClick = { onAction("start") },
                enabled = !state.isActionRunning,
                modifier = Modifier.weight(1f),
            ) { Text("Start") }
            OutlinedButton(
                onClick = { pendingConfirm = "stop" },
                enabled = !state.isActionRunning,
                modifier = Modifier.weight(1f),
            ) { Text("Stop") }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            OutlinedButton(
                onClick = { pendingConfirm = "restart" },
                enabled = !state.isActionRunning,
                modifier = Modifier.weight(1f),
            ) { Text("Restart") }
            OutlinedButton(
                onClick = { onAction("reconnect") },
                enabled = !state.isActionRunning,
                modifier = Modifier.weight(1f),
            ) { Text(if (isId) "Hubungkan Ulang WA" else "Reconnect WA") }
        }

        OutlinedButton(onClick = onOpenWhatsApp, modifier = Modifier.fillMaxWidth()) {
            Text(if (isId) "Buka Halaman Koneksi WhatsApp" else "Open WhatsApp Connection")
        }

        state.statusBanner?.let {
            Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.secondary)
        }
        state.errorMessage?.let {
            Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error)
        }
    }

    pendingConfirm?.let { action ->
        AlertDialog(
            onDismissRequest = { pendingConfirm = null },
            title = { Text(if (isId) "Konfirmasi Tindakan" else "Confirm Action") },
            text = {
                Text(
                    if (isId) "Apakah Anda yakin ingin menjalankan '$action' pada bot CUYARA?"
                    else "Are you sure you want to execute '$action' on CUYARA bot?"
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    val target = action
                    pendingConfirm = null
                    onAction(target)
                }) { Text(if (isId) "Lanjutkan" else "Proceed") }
            },
            dismissButton = {
                TextButton(onClick = { pendingConfirm = null }) {
                    Text(if (isId) "Batal" else "Cancel")
                }
            },
        )
    }
}
