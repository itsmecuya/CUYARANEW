package com.cuyara.botmanager.data.repository

import com.cuyara.botmanager.data.model.ActionResult
import com.cuyara.botmanager.data.model.BotProcessState
import com.cuyara.botmanager.data.model.BotStatus
import com.cuyara.botmanager.data.model.HealthResponse
import com.cuyara.botmanager.data.model.LogEntry
import com.cuyara.botmanager.data.model.LogLevel
import com.cuyara.botmanager.data.model.PluginItem
import com.cuyara.botmanager.data.model.RuntimeMetrics
import com.cuyara.botmanager.data.model.WhatsAppLinkState
import com.cuyara.botmanager.data.model.WhatsAppPairingInfo
import com.cuyara.botmanager.data.security.SecurityValidators
import kotlinx.coroutines.delay
import java.time.Instant

/**
 * Demo Mode in-memory repositories. Every record is explicitly flagged isSimulated = true.
 * Plugin names & categories mirror verified structure from https://github.com/itsmecuya/cuyara.
 */
class MockRepositoryStore {
    var processState: BotProcessState = BotProcessState.RUNNING
    var whatsappState: WhatsAppLinkState = WhatsAppLinkState.LINKED
    var uptimeSeconds: Long = 18_420L

    val plugins = mutableListOf(
        PluginItem("ai-gemini", "gemini", "ai", "Percakapan AI Gemini dengan memori sesi per pengguna.", ".gemini <pertanyaan>", listOf("g", "elysia"), cooldownSeconds = 5, isEnabled = true, isSimulated = true),
        PluginItem("ai-claude", "claude", "ai", "Asisten AI Claude untuk analisis teks dan tanya jawab.", ".claude <prompt>", emptyList(), cooldownSeconds = 5, isEnabled = true, isSimulated = true),
        PluginItem("main-menu", "menu", "main", "Menampilkan daftar menu dan kategori perintah CUYARA.", ".menu", listOf("allmenu", "listmenu"), cooldownSeconds = 3, isEnabled = true, isSimulated = true),
        PluginItem("main-ping", "ping", "main", "Memeriksa latensi respons bot dan status proses.", ".ping", listOf("ping2"), cooldownSeconds = 2, isEnabled = true, isSimulated = true),
        PluginItem("main-system", "system", "main", "Ringkasan runtime Node.js dan memori server.", ".system", listOf("stats"), cooldownSeconds = 3, isEnabled = true, isSimulated = true),
        PluginItem("owner-anticall", "anticall", "owner", "Menolak panggilan masuk WhatsApp secara otomatis.", ".anticall on/off", emptyList(), isOwner = true, isEnabled = false, isSimulated = true),
        PluginItem("owner-autoread", "autoread", "owner", "Menandai pesan masuk sebagai sudah dibaca otomatis.", ".autoread on/off", emptyList(), isOwner = true, isEnabled = false, isSimulated = true),
        PluginItem("owner-backupsession", "backupsession", "owner", "Cadangkan folder session compact secara manual.", ".backupsession", listOf("backupdb"), isOwner = true, isEnabled = true, isSimulated = true),
        PluginItem("group-antilinkall", "antilinkall", "group", "Proteksi grup terhadap tautan promosi atau spam.", ".antilinkall on/off", listOf("antilinkgc"), isGroup = true, isEnabled = true, isSimulated = true),
        PluginItem("group-antiremove", "antiremove", "group", "Mencatat dan memulihkan pesan grup yang dihapus.", ".antiremove on/off", emptyList(), isGroup = true, isEnabled = true, isSimulated = true),
        PluginItem("menfess-send", "menfess", "menfess", "Kirim pesan anonim dengan batas harian & jeda.", ".menfess nomor|pesan", listOf("balas", "ungkapmenfess"), isEnabled = true, isSimulated = true),
        PluginItem("download-ytdl", "ytdl", "download", "Pengunduh media video dan audio berbasis tautan.", ".ytdl <url>", listOf("ig", "pindl"), cooldownSeconds = 8, isEnabled = true, isSimulated = true),
    )

    val logs = mutableListOf(
        LogEntry("l-1", LogLevel.INFO, "plugins", "Loaded 1275 plugin definitions across 34 categories (Demo preview).", Instant.now().minusSeconds(120).toString()),
        LogEntry("l-2", LogLevel.INFO, "connection", "WhatsApp session linked via @rexxhayanasi/elaina-baileys (Demo).", Instant.now().minusSeconds(95).toString()),
        LogEntry("l-3", LogLevel.INFO, "database", "Local JSON store flushed (users, groups, settings, menfess).", Instant.now().minusSeconds(60).toString()),
        LogEntry("l-4", LogLevel.WARN, "scheduler", "Memory monitor threshold checked; temp cleaner completed.", Instant.now().minusSeconds(30).toString()),
        LogEntry("l-5", LogLevel.ERROR, "api-adapter", "Management REST API endpoint /api/v1/events not detected in upstream bot repo.", Instant.now().minusSeconds(10).toString()),
    )

    fun appendLog(level: LogLevel, source: String, rawMessage: String) {
        logs.add(
            0,
            LogEntry(
                id = "l-${System.nanoTime()}",
                level = level,
                source = source,
                message = SecurityValidators.redactSensitiveLog(rawMessage),
                timestamp = Instant.now().toString(),
            )
        )
        if (logs.size > 200) logs.removeAt(logs.lastIndex)
    }
}

class MockBotRepository(private val store: MockRepositoryStore) : BotRepository {
    override suspend fun checkHealth(): Result<HealthResponse> {
        delay(220)
        return Result.success(HealthResponse(ok = true, service = "demo-simulator", version = "3.5-demo", timestamp = Instant.now().toString()))
    }

    override suspend fun getStatus(): Result<BotStatus> {
        delay(200)
        return Result.success(
            BotStatus(
                name = "CUYARA Automation",
                version = "3.5 (Demo)",
                processState = store.processState,
                whatsappState = store.whatsappState,
                phoneNumber = null, // Never fabricate a real user phone number
                uptimeSeconds = if (store.processState == BotProcessState.RUNNING) store.uptimeSeconds else 0L,
                mode = "self",
                prefix = ".",
                nodeVersion = ">=22.0.0",
                lastSyncedAt = Instant.now().toString(),
                isSimulated = true,
            )
        )
    }

    override suspend fun startBot(): Result<ActionResult> {
        delay(500)
        store.processState = BotProcessState.RUNNING
        store.whatsappState = WhatsAppLinkState.LINKED
        store.appendLog(LogLevel.INFO, "lifecycle", "[DEMO] Simulated bot start completed.")
        return Result.success(ActionResult(true, "Simulated in Demo Mode — server bot was not modified.", isSimulated = true))
    }

    override suspend fun stopBot(): Result<ActionResult> {
        delay(450)
        store.processState = BotProcessState.STOPPED
        store.whatsappState = WhatsAppLinkState.UNLINKED
        store.appendLog(LogLevel.WARN, "lifecycle", "[DEMO] Simulated bot stop completed.")
        return Result.success(ActionResult(true, "Simulated in Demo Mode — server bot was not modified.", isSimulated = true))
    }

    override suspend fun restartBot(): Result<ActionResult> {
        delay(650)
        store.processState = BotProcessState.RUNNING
        store.whatsappState = WhatsAppLinkState.LINKED
        store.uptimeSeconds = 1L
        store.appendLog(LogLevel.INFO, "lifecycle", "[DEMO] Simulated bot restart completed.")
        return Result.success(ActionResult(true, "Simulated in Demo Mode — server bot was not modified.", isSimulated = true))
    }
}

class MockWhatsAppRepository(private val store: MockRepositoryStore) : WhatsAppRepository {
    override suspend fun getStatus(): Result<WhatsAppPairingInfo> {
        delay(200)
        return Result.success(
            WhatsAppPairingInfo(
                state = store.whatsappState,
                qrPayload = null,
                pairingCode = null,
                expiresInSeconds = null,
                endpointAvailable = false,
                message = "Demo Mode preview. Upstream itsmecuya/cuyara requires a companion REST endpoint for remote QR/pairing delivery.",
            )
        )
    }

    override suspend fun fetchQrOrPairing(): Result<WhatsAppPairingInfo> {
        delay(300)
        return Result.success(
            WhatsAppPairingInfo(
                state = WhatsAppLinkState.PAIRING_REQUIRED,
                qrPayload = "DEMO-ONLY-NOT-REAL-WHATSAPP-QR",
                pairingCode = "DEMO-0000",
                expiresInSeconds = 60,
                endpointAvailable = false,
                message = "Ephemeral Demo Mode preview only. Never stored permanently.",
            )
        )
    }

    override suspend fun reconnect(): Result<ActionResult> {
        delay(500)
        store.whatsappState = WhatsAppLinkState.LINKED
        store.appendLog(LogLevel.INFO, "whatsapp", "[DEMO] Simulated WhatsApp reconnect.")
        return Result.success(ActionResult(true, "Simulated reconnect in Demo Mode.", isSimulated = true))
    }
}

class MockPluginRepository(private val store: MockRepositoryStore) : PluginRepository {
    override suspend fun getPlugins(): Result<List<PluginItem>> {
        delay(180)
        return Result.success(store.plugins.toList())
    }

    override suspend fun enablePlugin(id: String): Result<ActionResult> {
        delay(180)
        val idx = store.plugins.indexOfFirst { it.id == id }
        if (idx == -1) return Result.failure(NoSuchElementException("Plugin not found: $id"))
        store.plugins[idx] = store.plugins[idx].copy(isEnabled = true)
        store.appendLog(LogLevel.INFO, "plugins", "[DEMO] Enabled plugin '${store.plugins[idx].name}' locally.")
        return Result.success(ActionResult(true, "Changed locally in Demo Mode only.", isSimulated = true))
    }

    override suspend fun disablePlugin(id: String): Result<ActionResult> {
        delay(180)
        val idx = store.plugins.indexOfFirst { it.id == id }
        if (idx == -1) return Result.failure(NoSuchElementException("Plugin not found: $id"))
        store.plugins[idx] = store.plugins[idx].copy(isEnabled = false)
        store.appendLog(LogLevel.WARN, "plugins", "[DEMO] Disabled plugin '${store.plugins[idx].name}' locally.")
        return Result.success(ActionResult(true, "Changed locally in Demo Mode only.", isSimulated = true))
    }
}

class MockLogsRepository(private val store: MockRepositoryStore) : LogsRepository {
    override suspend fun getLogs(limit: Int, offset: Int, level: LogLevel?): Result<List<LogEntry>> {
        delay(120)
        val filtered = if (level == null) store.logs else store.logs.filter { it.level == level }
        return Result.success(filtered.drop(offset.coerceAtLeast(0)).take(limit.coerceIn(1, 200)))
    }
}

class MockMetricsRepository(private val store: MockRepositoryStore) : MetricsRepository {
    override suspend fun getMetrics(): Result<RuntimeMetrics> {
        delay(180)
        val enabled = store.plugins.count { it.isEnabled }
        return Result.success(
            RuntimeMetrics(
                incomingMessages = if (store.processState == BotProcessState.RUNNING) 1_428 else 0,
                outgoingMessages = if (store.processState == BotProcessState.RUNNING) 1_319 else 0,
                activePlugins = enabled,
                totalPlugins = store.plugins.size,
                cpuPercent = if (store.processState == BotProcessState.RUNNING) 14.2 else 0.4,
                ramUsedMb = if (store.processState == BotProcessState.RUNNING) 318.0 else 42.0,
                ramTotalMb = 1024.0,
                lastSyncedAt = Instant.now().toString(),
                isSimulated = true,
            )
        )
    }
}
