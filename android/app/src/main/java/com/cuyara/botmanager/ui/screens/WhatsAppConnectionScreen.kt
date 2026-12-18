package com.cuyara.botmanager.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.cuyara.botmanager.data.model.AppLanguage
import com.cuyara.botmanager.ui.viewmodel.CuyaraUiState

@Composable
fun WhatsAppConnectionScreen(
    state: CuyaraUiState,
    onBack: () -> Unit,
    onRequestPairing: () -> Unit,
    onReconnect: () -> Unit,
    onClearEphemeral: () -> Unit = onBack,
) {
    val isId = state.language == AppLanguage.ID

    // Security requirement: wipe ephemeral QR & pairing code when leaving screen
    DisposableEffect(Unit) {
        onDispose { onClearEphemeral() }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(if (isId) "Koneksi WhatsApp" else "WhatsApp Connection", style = MaterialTheme.typography.headlineSmall)
            OutlinedButton(onClick = onBack) { Text(if (isId) "Kembali" else "Back") }
        }

        if (state.isActionRunning) {
            androidx.compose.material3.LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
        }

        state.errorMessage?.let { err ->
            Text(err, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Status: ${state.whatsappInfo.state.name}", style = MaterialTheme.typography.titleMedium)
                Text(
                    text = state.whatsappInfo.message
                        ?: if (isId) "Endpoint pairing belum tersedia di repository upstream."
                        else "Pairing endpoint is not yet available in upstream repository.",
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }

        state.whatsappInfo.pairingCode?.let { code ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(if (isId) "Kode Pairing Sementara (Tidak Disimpan)" else "Ephemeral Pairing Code (Not Persisted)")
                    Text(code, style = MaterialTheme.typography.headlineSmall)
                    state.whatsappInfo.expiresInSeconds?.let { exp ->
                        Text(
                            text = if (isId) "Berlaku sementara: ${exp} dtk" else "Expires in: ${exp}s",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(onClick = onRequestPairing, modifier = Modifier.weight(1f)) {
                Text(if (isId) "Muat QR / Pairing" else "Refresh QR / Pairing")
            }
            OutlinedButton(onClick = onReconnect, modifier = Modifier.weight(1f)) {
                Text("Reconnect")
            }
        }

        Text(
            text = if (isId) {
                "Keamanan: Kode pairing dan QR bersifat sementara di memori dan tidak pernah disimpan permanen atau dicatat ke log."
            } else {
                "Security: Pairing codes and QR payloads stay strictly ephemeral in memory and are never persisted or logged."
            },
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
