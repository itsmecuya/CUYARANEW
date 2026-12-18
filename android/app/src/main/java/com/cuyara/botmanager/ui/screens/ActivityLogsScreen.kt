package com.cuyara.botmanager.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.FilterChip
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import com.cuyara.botmanager.data.model.LogLevel
import com.cuyara.botmanager.ui.viewmodel.CuyaraUiState

@Composable
fun ActivityLogsScreen(
    state: CuyaraUiState,
    onLevelChange: (LogLevel?) -> Unit,
    onSearchChange: (String) -> Unit,
    onRefresh: () -> Unit,
    onClearLocal: () -> Unit,
) {
    val isId = state.language == AppLanguage.ID
    var showClearDialog by remember { mutableStateOf(false) }

    val filtered = remember(state.logs, state.logLevelFilter, state.logSearch) {
        val q = state.logSearch.trim().lowercase()
        state.logs.filter { entry ->
            val levelOk = state.logLevelFilter == null || entry.level == state.logLevelFilter
            val searchOk = q.isEmpty() ||
                entry.message.lowercase().contains(q) ||
                entry.source.lowercase().contains(q)
            levelOk && searchOk
        }.take(200)
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(if (isId) "Aktivitas & Log" else "Activity & Logs", style = MaterialTheme.typography.headlineSmall)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedButton(onClick = onRefresh) { Text(if (isId) "Muat" else "Refresh") }
                    OutlinedButton(
                        onClick = { showClearDialog = true },
                        enabled = state.logs.isNotEmpty(),
                    ) { Text(if (isId) "Bersihkan" else "Clear") }
                }
            }
        }

        if (state.isLoading) {
            item { LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) }
        }

        item {
            OutlinedTextField(
                value = state.logSearch,
                onValueChange = onSearchChange,
                label = { Text(if (isId) "Cari log..." else "Search logs...") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
        }

        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = state.logLevelFilter == null, onClick = { onLevelChange(null) }, label = { Text(if (isId) "Semua" else "All") })
                LogLevel.entries.forEach { level ->
                    FilterChip(
                        selected = state.logLevelFilter == level,
                        onClick = { onLevelChange(level) },
                        label = { Text(level.name) },
                    )
                }
            }
        }

        item {
            Text(
                text = if (isId) {
                    "Token, password, dan kode pairing otomatis disensor. Dibatasi maksimal 200 entri lokal."
                } else {
                    "Tokens, passwords, and pairing codes are automatically redacted. Capped at 200 local entries."
                },
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        if (filtered.isEmpty()) {
            item {
                Text(
                    text = if (isId) "Tidak ada entri log yang sesuai." else "No log entries match the current filter.",
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(vertical = 24.dp),
                )
            }
        }

        items(filtered, key = { it.id }) { entry ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text("${entry.level.name} · ${entry.source} · ${entry.timestamp}", style = MaterialTheme.typography.labelMedium)
                    Text(entry.message, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }

    if (showClearDialog) {
        AlertDialog(
            onDismissRequest = { showClearDialog = false },
            title = { Text(if (isId) "Bersihkan Tampilan Log Lokal?" else "Clear Local Log View?") },
            text = {
                Text(
                    if (isId) "Hanya membersihkan tampilan log di perangkat ini. File log server tidak disentuh."
                    else "Clears only the local view on this device. Server log files remain untouched."
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    showClearDialog = false
                    onClearLocal()
                }) { Text(if (isId) "Bersihkan" else "Clear") }
            },
            dismissButton = {
                TextButton(onClick = { showClearDialog = false }) {
                    Text(if (isId) "Batal" else "Cancel")
                }
            },
        )
    }
}
