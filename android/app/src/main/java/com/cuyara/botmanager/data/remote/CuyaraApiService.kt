package com.cuyara.botmanager.data.remote

import com.cuyara.botmanager.data.model.ActionResult
import com.cuyara.botmanager.data.model.BotStatus
import com.cuyara.botmanager.data.model.HealthResponse
import com.cuyara.botmanager.data.model.LogEntry
import com.cuyara.botmanager.data.model.PluginItem
import com.cuyara.botmanager.data.model.RuntimeMetrics
import com.cuyara.botmanager.data.model.WhatsAppPairingInfo
import retrofit2.http.GET
import retrofit2.http.Headers
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

/**
 * Backend REST API contract expected by CUYARA Bot Manager.
 * Note: As verified against https://github.com/itsmecuya/cuyara, the upstream bot repo
 * does not yet expose these endpoints; a companion management adapter must implement them.
 */
interface CuyaraApiService {

    @GET("api/v1/health")
    suspend fun health(): HealthResponse

    @GET("api/v1/bot/status")
    suspend fun getBotStatus(): BotStatus

    @POST("api/v1/bot/start")
    suspend fun startBot(): ActionResult

    @POST("api/v1/bot/stop")
    suspend fun stopBot(): ActionResult

    @POST("api/v1/bot/restart")
    suspend fun restartBot(): ActionResult

    @GET("api/v1/whatsapp/status")
    suspend fun getWhatsAppStatus(): WhatsAppPairingInfo

    @Headers("Cache-Control: no-store", "Pragma: no-cache")
    @GET("api/v1/whatsapp/qr")
    suspend fun getWhatsAppQr(): WhatsAppPairingInfo

    @POST("api/v1/whatsapp/reconnect")
    suspend fun reconnectWhatsApp(): ActionResult

    @GET("api/v1/plugins")
    suspend fun getPlugins(): List<PluginItem>

    @POST("api/v1/plugins/{id}/enable")
    suspend fun enablePlugin(@Path("id") id: String): ActionResult

    @POST("api/v1/plugins/{id}/disable")
    suspend fun disablePlugin(@Path("id") id: String): ActionResult

    @GET("api/v1/logs")
    suspend fun getLogs(
        @Query("limit") limit: Int = 100,
        @Query("offset") offset: Int = 0,
        @Query("level") level: String? = null,
    ): List<LogEntry>

    @GET("api/v1/metrics")
    suspend fun getMetrics(): RuntimeMetrics
}
