package com.cuyara.botmanager.data.repository

import com.cuyara.botmanager.data.model.ActionResult
import com.cuyara.botmanager.data.model.BotStatus
import com.cuyara.botmanager.data.model.HealthResponse
import com.cuyara.botmanager.data.model.LogEntry
import com.cuyara.botmanager.data.model.LogLevel
import com.cuyara.botmanager.data.model.PluginItem
import com.cuyara.botmanager.data.model.RuntimeMetrics
import com.cuyara.botmanager.data.model.WhatsAppPairingInfo
import com.cuyara.botmanager.data.remote.CuyaraApiService
import com.cuyara.botmanager.data.security.SecurityValidators
import kotlinx.coroutines.CancellationException
import retrofit2.HttpException
import java.io.IOException

private inline fun <T> safeApiCall(block: () -> T): Result<T> {
    return try {
        Result.success(block())
    } catch (e: CancellationException) {
        throw e
    } catch (e: HttpException) {
        val label = when (e.code()) {
            401 -> "Unauthorized (401): Check API token."
            403 -> "Forbidden (403): Insufficient backend permissions."
            404 -> "Endpoint not implemented (404) on server."
            in 500..599 -> "Server error (${e.code()})."
            else -> "HTTP error (${e.code()})."
        }
        Result.failure(IllegalStateException(label, e))
    } catch (e: IOException) {
        Result.failure(IllegalStateException("Network unavailable or server unreachable.", e))
    } catch (e: Exception) {
        Result.failure(IllegalStateException("Unexpected response error.", e))
    }
}

class RemoteBotRepository(private val apiProvider: () -> CuyaraApiService) : BotRepository {
    override suspend fun checkHealth(): Result<HealthResponse> = safeApiCall { apiProvider().health() }
    override suspend fun getStatus(): Result<BotStatus> = safeApiCall { apiProvider().getBotStatus().copy(isSimulated = false) }
    override suspend fun startBot(): Result<ActionResult> = safeApiCall { apiProvider().startBot().copy(isSimulated = false) }
    override suspend fun stopBot(): Result<ActionResult> = safeApiCall { apiProvider().stopBot().copy(isSimulated = false) }
    override suspend fun restartBot(): Result<ActionResult> = safeApiCall { apiProvider().restartBot().copy(isSimulated = false) }
}

class RemoteWhatsAppRepository(private val apiProvider: () -> CuyaraApiService) : WhatsAppRepository {
    override suspend fun getStatus(): Result<WhatsAppPairingInfo> = safeApiCall { apiProvider().getWhatsAppStatus() }
    override suspend fun fetchQrOrPairing(): Result<WhatsAppPairingInfo> = safeApiCall { apiProvider().getWhatsAppQr() }
    override suspend fun reconnect(): Result<ActionResult> = safeApiCall { apiProvider().reconnectWhatsApp().copy(isSimulated = false) }
}

class RemotePluginRepository(private val apiProvider: () -> CuyaraApiService) : PluginRepository {
    override suspend fun getPlugins(): Result<List<PluginItem>> = safeApiCall {
        apiProvider().getPlugins().map { it.copy(isSimulated = false) }
    }
    override suspend fun enablePlugin(id: String): Result<ActionResult> = safeApiCall {
        apiProvider().enablePlugin(id).copy(isSimulated = false)
    }
    override suspend fun disablePlugin(id: String): Result<ActionResult> = safeApiCall {
        apiProvider().disablePlugin(id).copy(isSimulated = false)
    }
}

class RemoteLogsRepository(private val apiProvider: () -> CuyaraApiService) : LogsRepository {
    override suspend fun getLogs(limit: Int, offset: Int, level: LogLevel?): Result<List<LogEntry>> = safeApiCall {
        apiProvider().getLogs(
            limit = limit.coerceIn(1, 200),
            offset = offset.coerceAtLeast(0),
            level = level?.name?.lowercase(),
        ).map { entry -> entry.copy(message = SecurityValidators.redactSensitiveLog(entry.message)) }
    }
}

class RemoteMetricsRepository(private val apiProvider: () -> CuyaraApiService) : MetricsRepository {
    override suspend fun getMetrics(): Result<RuntimeMetrics> = safeApiCall {
        apiProvider().getMetrics().copy(isSimulated = false)
    }
}
