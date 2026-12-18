package com.cuyara.botmanager.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.cuyara.botmanager.data.model.AppLanguage
import com.cuyara.botmanager.data.model.AppThemeMode
import com.cuyara.botmanager.ui.viewmodel.CuyaraUiState

@Composable
fun SettingsScreen(
    state: CuyaraUiState,
    onSaveConnection: (String, String) -> Unit,
    onTestConnection: (String, String) -> Unit,
    onSwitchDemo: () -> Unit,
    onClearToken: () -> Unit,
    onThemeChange: (AppThemeMode) -> Unit,
    onLanguageChange: (AppLanguage) -> Unit,
    onAutoRefreshChange: (Boolean) -> Unit,
    onNotificationsChange: (Boolean) -> Unit,
) {
    val isId = state.language == AppLanguage.ID
    var serverUrlInput by remember(state.serverUrl) { mutableStateOf(state.serverUrl) }
    var apiTokenInput by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(if (isId) "Pengaturan" else "Settings", style = MaterialTheme.typography.headlineSmall)

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(if (isId) "Koneksi Server" else "Server Connection", style = MaterialTheme.typography.titleMedium)
                OutlinedTextField(
                    value = serverUrlInput,
                    onValueChange = { serverUrlInput = it },
                    label = { Text("Server URL (HTTPS)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = apiTokenInput,
                    onValueChange = { apiTokenInput = it },
                    label = { Text(if (state.hasStoredToken) "API Token (Stored in Keystore)" else "API Token") },
                    visualTransformation = PasswordVisualTransformation(),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                state.urlValidationError?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.labelMedium)
                }
                state.connectionTestMessage?.let {
                    Text(it, color = MaterialTheme.colorScheme.secondary, style = MaterialTheme.typography.labelMedium)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = {
                            onSaveConnection(serverUrlInput, apiTokenInput)
                            apiTokenInput = ""
                        },
                        modifier = Modifier.weight(1f),
                    ) { Text(if (isId) "Simpan" else "Save") }
                    OutlinedButton(
                        onClick = {
                            onTestConnection(serverUrlInput, apiTokenInput)
                            apiTokenInput = ""
                        },
                        modifier = Modifier.weight(1f),
                    ) {
                        Text(if (isId) "Uji Koneksi" else "Test")
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(onClick = onSwitchDemo, modifier = Modifier.weight(1f)) {
                        Text("Demo Mode")
                    }
                    OutlinedButton(onClick = onClearToken, modifier = Modifier.weight(1f)) {
                        Text(if (isId) "Hapus Token" else "Clear Token")
                    }
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(if (isId) "Tampilan & Bahasa" else "Appearance & Language", style = MaterialTheme.typography.titleMedium)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AppThemeMode.entries.forEach { mode ->
                        FilterChip(
                            selected = state.themeMode == mode,
                            onClick = { onThemeChange(mode) },
                            label = { Text(mode.name) },
                        )
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = state.language == AppLanguage.ID,
                        onClick = { onLanguageChange(AppLanguage.ID) },
                        label = { Text("Bahasa Indonesia") },
                    )
                    FilterChip(
                        selected = state.language == AppLanguage.EN,
                        onClick = { onLanguageChange(AppLanguage.EN) },
                        label = { Text("English") },
                    )
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(if (isId) "Segarkan Otomatis" else "Auto Refresh")
                    Switch(checked = state.autoRefresh, onCheckedChange = onAutoRefreshChange)
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(if (isId) "Notifikasi" else "Notifications")
                    Switch(checked = state.notificationsEnabled, onCheckedChange = onNotificationsChange)
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(if (isId) "Privasi & Keamanan" else "Privacy & Security", style = MaterialTheme.typography.titleMedium)
                Text(
                    if (isId) "API token dienkripsi dengan Android Keystore (AES-256-GCM). Rilis produksi mewajibkan HTTPS dan melarang penyimpanan permanen kode pairing."
                    else "API tokens are encrypted with Android Keystore (AES-256-GCM). Release builds enforce HTTPS and never persist pairing payloads.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(if (isId) "Tentang Pengembang" else "About Developer", style = MaterialTheme.typography.titleMedium)
                Text("CUYARA Bot Manager · v1.0.0")
                Text("Application ID: com.cuyara.botmanager", style = MaterialTheme.typography.labelMedium)
                Text("Created and developed by SURYA ALFARIZKY")
                Text("GitHub: itsmecuya · @ITSME.CUYA")
            }
        }
    }
}
