package com.cuyara.botmanager.data.remote

import com.cuyara.botmanager.data.model.ConnectionState
import com.cuyara.botmanager.data.model.WsEventEnvelope
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import kotlin.math.min
import kotlin.math.pow

/**
 * OkHttp WebSocket client for /api/v1/events with exponential backoff reconnection.
 * Never logs raw bearer tokens.
 */
class CuyaraWebSocketClient(
    private val okHttpClient: OkHttpClient,
    private val json: Json,
    private val scope: CoroutineScope,
) {
    private var webSocket: WebSocket? = null
    private var reconnectJob: Job? = null
    private var attempt = 0
    private var shouldReconnect = false
    private var lastBaseUrl: String? = null
    private var lastTokenProvider: (() -> String?)? = null

    private val _connectionState = MutableStateFlow(ConnectionState.DISCONNECTED)
    val connectionState: StateFlow<ConnectionState> = _connectionState

    private val _events = MutableSharedFlow<WsEventEnvelope>(extraBufferCapacity = 64)
    val events: SharedFlow<WsEventEnvelope> = _events

    fun connect(baseUrl: String, tokenProvider: () -> String?) {
        disconnect()
        shouldReconnect = true
        lastBaseUrl = baseUrl
        lastTokenProvider = tokenProvider
        attempt = 0
        openSocket(baseUrl, tokenProvider)
    }

    private fun openSocket(baseUrl: String, tokenProvider: () -> String?) {
        _connectionState.value = ConnectionState.CONNECTING
        val wsUrl = baseUrl
            .trimEnd('/')
            .replaceFirst("https://", "wss://")
            .replaceFirst("http://", "ws://") + "/api/v1/events"

        val requestBuilder = Request.Builder().url(wsUrl)
        tokenProvider()?.takeIf { it.isNotBlank() }?.let { token ->
            requestBuilder.addHeader("Authorization", "Bearer $token")
        }

        webSocket = okHttpClient.newWebSocket(requestBuilder.build(), object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                attempt = 0
                _connectionState.value = ConnectionState.CONNECTED
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                val parsed = runCatching { json.decodeFromString<WsEventEnvelope>(text) }.getOrNull()
                if (parsed != null) {
                    _events.tryEmit(parsed)
                }
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                _connectionState.value = ConnectionState.DISCONNECTED
                scheduleReconnect()
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                _connectionState.value = ConnectionState.ERROR
                if (response?.code == 401 || response?.code == 403) {
                    shouldReconnect = false
                    return
                }
                scheduleReconnect()
            }
        })
    }

    private fun scheduleReconnect() {
        if (!shouldReconnect) return
        val url = lastBaseUrl ?: return
        val tokenProvider = lastTokenProvider ?: return
        reconnectJob?.cancel()
        val delayMs = calculateBackoffMs(attempt)
        attempt += 1
        reconnectJob = scope.launch {
            delay(delayMs)
            if (shouldReconnect) {
                openSocket(url, tokenProvider)
            }
        }
    }

    fun disconnect() {
        shouldReconnect = false
        reconnectJob?.cancel()
        webSocket?.close(1000, "Client disconnect")
        webSocket = null
        _connectionState.value = ConnectionState.DISCONNECTED
    }

    companion object {
        fun calculateBackoffMs(attempt: Int, baseMs: Long = 1_500L, maxMs: Long = 30_000L): Long {
            val safeAttempt = attempt.coerceAtLeast(0).coerceAtMost(10)
            return min(maxMs, (baseMs * 2.0.pow(safeAttempt.toDouble())).toLong())
        }
    }
}
