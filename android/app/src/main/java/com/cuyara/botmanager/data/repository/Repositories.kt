package com.cuyara.botmanager.data.repository

import com.cuyara.botmanager.data.model.ActionResult
import com.cuyara.botmanager.data.model.BotStatus
import com.cuyara.botmanager.data.model.HealthResponse
import com.cuyara.botmanager.data.model.LogEntry
import com.cuyara.botmanager.data.model.LogLevel
import com.cuyara.botmanager.data.model.PluginItem
import com.cuyara.botmanager.data.model.RuntimeMetrics
import com.cuyara.botmanager.data.model.WhatsAppPairingInfo

interface BotRepository {
    suspend fun checkHealth(): Result<HealthResponse>
    suspend fun getStatus(): Result<BotStatus>
    suspend fun startBot(): Result<ActionResult>
    suspend fun stopBot(): Result<ActionResult>
    suspend fun restartBot(): Result<ActionResult>
}

interface WhatsAppRepository {
    suspend fun getStatus(): Result<WhatsAppPairingInfo>
    suspend fun fetchQrOrPairing(): Result<WhatsAppPairingInfo>
    suspend fun reconnect(): Result<ActionResult>
}

interface PluginRepository {
    suspend fun getPlugins(): Result<List<PluginItem>>
    suspend fun enablePlugin(id: String): Result<ActionResult>
    suspend fun disablePlugin(id: String): Result<ActionResult>
}

interface LogsRepository {
    suspend fun getLogs(limit: Int = 100, offset: Int = 0, level: LogLevel? = null): Result<List<LogEntry>>
}

interface MetricsRepository {
    suspend fun getMetrics(): Result<RuntimeMetrics>
}
