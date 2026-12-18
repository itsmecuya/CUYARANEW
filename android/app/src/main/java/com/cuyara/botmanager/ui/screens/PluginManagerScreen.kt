package com.cuyara.botmanager.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.cuyara.botmanager.data.model.AppLanguage
import com.cuyara.botmanager.data.model.ConnectionState
import com.cuyara.botmanager.data.model.PluginItem
import com.cuyara.botmanager.ui.viewmodel.CuyaraUiState

@Composable
fun PluginManagerScreen(
    state: CuyaraUiState,
    onSearchChange: (String) -> Unit,
    onCategoryChange: (String) -> Unit,
    onTogglePlugin: (String, Boolean) -> Unit,
    onRefresh: () -> Unit,
) {
    val isId = state.language == AppLanguage.ID
    var selectedPlugin by remember { mutableStateOf<PluginItem?>(null) }
    var statusFilter by remember { mutableStateOf("all") }

    val categories = remember(state.plugins) {
        listOf("all") + state.plugins.map { it.category }.distinct().sorted()
    }
    val filtered = remember(state.plugins, state.pluginSearch, state.selectedPluginCategory, statusFilter) {
        val q = state.pluginSearch.trim().lowercase()
        state.plugins.filter { plugin ->
            val catOk = state.selectedPluginCategory == "all" || plugin.category == state.selectedPluginCategory
            val statusOk = when (statusFilter) {
                "enabled" -> plugin.isEnabled
                "disabled" -> !plugin.isEnabled
                else -> true
            }
            val qOk = q.isEmpty() ||
                plugin.name.lowercase().contains(q) ||
                plugin.description.lowercase().contains(q) ||
                plugin.category.lowercase().contains(q) ||
                plugin.aliases.any { it.lowercase().contains(q) }
            catOk && statusOk && qOk
        }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text(if (isId) "Manajer Plugin" else "Plugin Manager", style = MaterialTheme.typography.headlineSmall)
                OutlinedButton(onClick = onRefresh) { Text(if (isId) "Segarkan" else "Refresh") }
            }
        }

        if (state.connectionState == ConnectionState.DEMO_MODE) {
            item {
                Text(
                    text = if (isId) "Mode Demo: Toggle hanya mengubah simulasi lokal."
                    else "Demo Mode: Toggles modify local simulation state only.",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.secondary,
                )
            }
        }

        item {
            OutlinedTextField(
                value = state.pluginSearch,
                onValueChange = onSearchChange,
                label = { Text(if (isId) "Cari plugin..." else "Search plugins...") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
        }

        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("all" to (if (isId) "Semua" else "All"), "enabled" to (if (isId) "Aktif" else "Enabled"), "disabled" to (if (isId) "Nonaktif" else "Disabled"))
                    .forEach { (key, label) ->
                        FilterChip(
                            selected = statusFilter == key,
                            onClick = { statusFilter = key },
                            label = { Text(label) },
                        )
                    }
            }
        }

        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(categories) { cat ->
                    FilterChip(
                        selected = state.selectedPluginCategory == cat,
                        onClick = { onCategoryChange(cat) },
                        label = { Text(if (cat == "all") (if (isId) "Semua" else "All") else cat) },
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                Text(
                    text = if (isId) "Tidak ada plugin yang cocok dengan filter." else "No plugins match the current filter.",
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.padding(vertical = 24.dp),
                )
            }
        }

        items(filtered, key = { it.id }) { plugin ->
            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { selectedPlugin = plugin }
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                        Text("${plugin.name} · ${plugin.category}", style = MaterialTheme.typography.titleMedium)
                        Text(plugin.description, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        if (plugin.usage.isNotBlank()) {
                            Text(plugin.usage, style = MaterialTheme.typography.labelMedium)
                        }
                    }
                    Switch(
                        checked = plugin.isEnabled,
                        onCheckedChange = { onTogglePlugin(plugin.id, plugin.isEnabled) },
                    )
                }
            }
        }
    }

    selectedPlugin?.let { plugin ->
        AlertDialog(
            onDismissRequest = { selectedPlugin = null },
            title = { Text("${plugin.name} · ${plugin.category}") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(plugin.description)
                    Text("Usage: ${plugin.usage.ifBlank { "—" }}", style = MaterialTheme.typography.labelMedium)
                    Text("Aliases: ${plugin.aliases.joinToString(", ").ifBlank { "—" }}", style = MaterialTheme.typography.labelMedium)
                    Text("Cooldown: ${plugin.cooldownSeconds}s", style = MaterialTheme.typography.labelMedium)
                    val accessFlags = buildList {
                        if (plugin.isOwner) add("Owner")
                        if (plugin.isPremium) add("Premium")
                        if (plugin.isGroup) add("Group")
                    }.joinToString(" · ").ifBlank { "Public" }
                    Text("Access: $accessFlags", style = MaterialTheme.typography.labelMedium)
                    if (plugin.isSimulated) {
                        Text(
                            text = if (isId) "Mode Demo: Data simulasi lokal." else "Demo Mode: Local simulated state.",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.secondary,
                        )
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = { selectedPlugin = null }) {
                    Text(if (isId) "Tutup" else "Close")
                }
            },
        )
    }
}
