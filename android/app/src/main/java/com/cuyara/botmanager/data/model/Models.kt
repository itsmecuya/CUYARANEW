package com.cuyara.botmanager.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class ConnectionState {
    @SerialName("connected") CONNECTED,
    @SerialName("disconnected") DISCONNECTED,
    @SerialName("connecting") CONNECTING,
    @SerialName("error") ERROR,
    @SerialName("demo_mode") DEMO_MODE,
}

@Serializable
enum class BotProcessState {
    @SerialName("running") RUNNING,
    @SerialName("stopped") STOPPED,
    @SerialName("starting") STARTING,
    @SerialName("stopping") STOPPING,
    @SerialName("restarting") RESTARTING,
    @SerialName("error") ERROR,
    @SerialName("unknown") UNKNOWN,
}

@Serializable
enum class WhatsAppLinkState {
    @SerialName("linked") LINKED,
    @SerialName("unlinked") UNLINKED,
    @SerialName("pairing_required") PAIRING_REQUIRED,
    @SerialName("reconnecting") RECONNECTING,
    @SerialName("not_available") NOT_AVAILABLE,
    @SerialName("error") ERROR,
}

@Serializable
enum class LogLevel {
    @SerialName("info") INFO,
    @SerialName("warn") WARN,
    @SerialName("error") ERROR,
}

enum class AppThemeMode {
    SYSTEM,
    LIGHT,
    DARK,
}

enum class AppLanguage {
    ID,
    EN,
}

enum class AppDataMode {
    DEMO,
    REMOTE,
}

@Serializable
data class HealthResponse(
    val ok: Boolean,
    val service: String = "cuyara-manager-api",
    val version: String? = null,
    val timestamp: String? = null,
)

@Serializable
data class BotStatus(
    val name: String = "CUYARA Automation",
    val version: String? = null,
    val processState: BotProcessState = BotProcessState.UNKNOWN,
    val whatsappState: WhatsAppLinkState = WhatsAppLinkState.NOT_AVAILABLE,
    val phoneNumber: String? = null,
    val uptimeSeconds: Long? = null,
    val mode: String? = null,
    val prefix: String? = null,
    val nodeVersion: String? = null,
    val lastSyncedAt: String? = null,
    val isSimulated: Boolean = false,
)

@Serializable
data class WhatsAppPairingInfo(
    val state: WhatsAppLinkState = WhatsAppLinkState.NOT_AVAILABLE,
    val qrPayload: String? = null, // Ephemeral — never persisted to disk
    val pairingCode: String? = null, // Ephemeral — never persisted to disk
    val expiresInSeconds: Int? = null,
    val phoneNumber: String? = null,
    val lastConnectedAt: String? = null,
    val endpointAvailable: Boolean = false,
    val message: String? = null,
)

@Serializable
data class PluginItem(
    val id: String,
    val name: String,
    val category: String,
    val description: String,
    val usage: String = "",
    val aliases: List<String> = emptyList(),
    val isOwner: Boolean = false,
    val isPremium: Boolean = false,
    val isGroup: Boolean = false,
    val isEnabled: Boolean = true,
    val cooldownSeconds: Int = 0,
    val isSimulated: Boolean = false,
)

@Serializable
data class LogEntry(
    val id: String,
    val level: LogLevel,
    val source: String,
    val message: String,
    val timestamp: String,
)

@Serializable
data class RuntimeMetrics(
    val incomingMessages: Int? = null,
    val outgoingMessages: Int? = null,
    val activePlugins: Int? = null,
    val totalPlugins: Int? = null,
    val cpuPercent: Double? = null,
    val ramUsedMb: Double? = null,
    val ramTotalMb: Double? = null,
    val lastSyncedAt: String? = null,
    val isSimulated: Boolean = false,
)

@Serializable
data class ActionResult(
    val success: Boolean,
    val message: String,
    val isSimulated: Boolean = false,
)

@Serializable
data class WsEventEnvelope(
    val type: String,
    val payload: String? = null,
    val timestamp: String? = null,
)
