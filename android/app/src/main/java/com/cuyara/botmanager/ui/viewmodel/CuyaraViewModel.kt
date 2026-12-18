package com.cuyara.botmanager.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.cuyara.botmanager.data.model.AppDataMode
import com.cuyara.botmanager.data.model.AppLanguage
import com.cuyara.botmanager.data.model.AppThemeMode
import com.cuyara.botmanager.data.model.BotStatus
import com.cuyara.botmanager.data.model.ConnectionState
import com.cuyara.botmanager.data.model.LogEntry
import com.cuyara.botmanager.data.model.LogLevel
import com.cuyara.botmanager.data.model.PluginItem
import com.cuyara.botmanager.data.model.RuntimeMetrics
import com.cuyara.botmanager.data.model.WhatsAppPairingInfo
import com.cuyara.botmanager.data.security.UrlValidationResult
import com.cuyara.botmanager.di.AppContainer
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class CuyaraUiState(
    val dataMode: AppDataMode = AppDataMode.DEMO,
    val connectionState: ConnectionState = ConnectionState.DEMO_MODE,
    val themeMode: AppThemeMode = AppThemeMode.SYSTEM,
    val language: AppLanguage = AppLanguage.ID,
    val serverUrl: String = "",
    val hasStoredToken: Boolean = false,
    val autoRefresh: Boolean = true,
    val notificationsEnabled: Boolean = true,
    val botStatus: BotStatus = BotStatus(isSimulated = true),
    val whatsappInfo: WhatsAppPairingInfo = WhatsAppPairingInfo(),
    val metrics: RuntimeMetrics = RuntimeMetrics(isSimulated = true),
    val plugins: List<PluginItem> = emptyList(),
    val logs: List<LogEntry> = emptyList(),
    val pluginSearch: String = "",
    val selectedPluginCategory: String = "all",
    val logLevelFilter: LogLevel? = null,
    val logSearch: String = "",
    val isLoading: Boolean = false,
    val isActionRunning: Boolean = false,
    val statusBanner: String? = null,
    val errorMessage: String? = null,
    val urlValidationError: String? = null,
    val connectionTestMessage: String? = null,
)

class CuyaraViewModel(private val container: AppContainer) : ViewModel() {
    private val _uiState = MutableStateFlow(CuyaraUiState())
    val uiState: StateFlow<CuyaraUiState> = _uiState.asStateFlow()

    private var refreshJob: Job? = null

    init {
        viewModelScope.launch {
            val prefs = container.preferencesStore.preferencesFlow.first()
            _uiState.update {
                it.copy(
                    serverUrl = prefs.serverUrl,
                    dataMode = prefs.dataMode,
                    themeMode = prefs.themeMode,
                    language = prefs.language,
                    autoRefresh = prefs.autoRefresh,
                    notificationsEnabled = prefs.notificationsEnabled,
                    hasStoredToken = container.credentialStore.hasToken(),
                    connectionState = if (prefs.dataMode == AppDataMode.DEMO) ConnectionState.DEMO_MODE else ConnectionState.DISCONNECTED,
                )
            }
            if (prefs.dataMode == AppDataMode.REMOTE && prefs.serverUrl.isNotBlank()) {
                container.configureRemoteBaseUrl(prefs.serverUrl)
            }
            refreshAll()
            observeWebSocketEvents()
        }
    }

    private fun observeWebSocketEvents() {
        viewModelScope.launch {
            container.webSocketClient.events.collect {
                if (_uiState.value.dataMode == AppDataMode.REMOTE) {
                    refreshAll()
                }
            }
        }
    }

    fun refreshAll() {
        refreshJob?.cancel()
        refreshJob = viewModelScope.launch {
            val mode = _uiState.value.dataMode
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }

            val statusResult = container.botRepository(mode).getStatus()
            val metricsResult = container.metricsRepository(mode).getMetrics()
            val pluginsResult = container.pluginRepository(mode).getPlugins()
            val logsResult = container.logsRepository(mode).getLogs(limit = 100)
            val waResult = container.whatsappRepository(mode).getStatus()

            val firstError = statusResult.exceptionOrNull()?.message
                ?: metricsResult.exceptionOrNull()?.message
                ?: pluginsResult.exceptionOrNull()?.message

            _uiState.update { state ->
                state.copy(
                    isLoading = false,
                    botStatus = statusResult.getOrDefault(state.botStatus),
                    metrics = metricsResult.getOrDefault(state.metrics),
                    plugins = pluginsResult.getOrDefault(state.plugins),
                    logs = logsResult.getOrDefault(state.logs),
                    whatsappInfo = waResult.getOrDefault(state.whatsappInfo),
                    connectionState = when {
                        mode == AppDataMode.DEMO -> ConnectionState.DEMO_MODE
                        statusResult.isSuccess -> ConnectionState.CONNECTED
                        else -> ConnectionState.ERROR
                    },
                    errorMessage = firstError,
                )
            }
        }
    }

    fun performBotAction(action: String) {
        viewModelScope.launch {
            val mode = _uiState.value.dataMode
            val repo = container.botRepository(mode)
            _uiState.update { it.copy(isActionRunning = true, errorMessage = null, statusBanner = null) }

            val result = when (action) {
                "start" -> repo.startBot()
                "stop" -> repo.stopBot()
                "restart" -> repo.restartBot()
                "reconnect" -> container.whatsappRepository(mode).reconnect()
                else -> Result.failure(IllegalArgumentException("Unknown action"))
            }

            result.fold(
                onSuccess = { res ->
                    _uiState.update { it.copy(isActionRunning = false, statusBanner = res.message) }
                    refreshAll()
                },
                onFailure = { err ->
                    _uiState.update {
                        it.copy(
                            isActionRunning = false,
                            errorMessage = err.message ?: "Action failed.",
                        )
                    }
                }
            )
        }
    }

    fun requestWhatsAppPairing() {
        viewModelScope.launch {
            val mode = _uiState.value.dataMode
            _uiState.update { it.copy(isActionRunning = true, errorMessage = null) }
            container.whatsappRepository(mode).fetchQrOrPairing().fold(
                onSuccess = { info ->
                    _uiState.update { it.copy(isActionRunning = false, whatsappInfo = info) }
                },
                onFailure = { err ->
                    _uiState.update { it.copy(isActionRunning = false, errorMessage = err.message) }
                }
            )
        }
    }

    fun clearEphemeralPairing() {
        _uiState.update {
            it.copy(
                whatsappInfo = it.whatsappInfo.copy(qrPayload = null, pairingCode = null, expiresInSeconds = null)
            )
        }
    }

    fun togglePlugin(pluginId: String, currentlyEnabled: Boolean) {
        viewModelScope.launch {
            val mode = _uiState.value.dataMode
            val repo = container.pluginRepository(mode)
            val result = if (currentlyEnabled) repo.disablePlugin(pluginId) else repo.enablePlugin(pluginId)
            result.fold(
                onSuccess = { res ->
                    _uiState.update { it.copy(statusBanner = res.message) }
                    refreshAll()
                },
                onFailure = { err ->
                    _uiState.update { it.copy(errorMessage = err.message) }
                }
            )
        }
    }

    fun updatePluginSearch(query: String) = _uiState.update { it.copy(pluginSearch = query) }
    fun updatePluginCategory(category: String) = _uiState.update { it.copy(selectedPluginCategory = category) }
    fun updateLogLevel(level: LogLevel?) = _uiState.update { it.copy(logLevelFilter = level) }
    fun updateLogSearch(query: String) = _uiState.update { it.copy(logSearch = query) }
    fun clearLocalLogs() = _uiState.update { it.copy(logs = emptyList(), statusBanner = "Local log view cleared. Server log files were not modified.") }

    fun saveConnectionSettings(rawUrl: String, newApiToken: String) {
        viewModelScope.launch {
            when (val validation = container.configureRemoteBaseUrl(rawUrl)) {
                is UrlValidationResult.Invalid -> {
                    _uiState.update { it.copy(urlValidationError = validation.reason, connectionTestMessage = null) }
                }
                is UrlValidationResult.Valid -> {
                    container.preferencesStore.updateServerUrl(validation.normalizedUrl)
                    if (newApiToken.isNotBlank()) {
                        container.credentialStore.saveApiToken(newApiToken)
                    }
                    _uiState.update {
                        it.copy(
                            serverUrl = validation.normalizedUrl,
                            hasStoredToken = container.credentialStore.hasToken(),
                            urlValidationError = null,
                            connectionTestMessage = "Saved securely using Android Keystore.",
                        )
                    }
                }
            }
        }
    }

    fun clearStoredToken() {
        container.credentialStore.clearApiToken()
        _uiState.update { it.copy(hasStoredToken = false, connectionTestMessage = "API token removed from Android Keystore.") }
    }

    fun testRemoteConnection(rawUrl: String = _uiState.value.serverUrl, newApiToken: String = "") {
        viewModelScope.launch {
            when (val validation = container.configureRemoteBaseUrl(rawUrl)) {
                is UrlValidationResult.Invalid -> {
                    _uiState.update {
                        it.copy(
                            urlValidationError = validation.reason,
                            connectionState = ConnectionState.ERROR,
                            connectionTestMessage = null,
                        )
                    }
                    return@launch
                }
                is UrlValidationResult.Valid -> {
                    container.preferencesStore.updateServerUrl(validation.normalizedUrl)
                    if (newApiToken.isNotBlank()) {
                        container.credentialStore.saveApiToken(newApiToken)
                    }
                    _uiState.update {
                        it.copy(
                            serverUrl = validation.normalizedUrl,
                            hasStoredToken = container.credentialStore.hasToken(),
                            isLoading = true,
                            urlValidationError = null,
                            connectionState = ConnectionState.CONNECTING,
                        )
                    }
                    container.botRepository(AppDataMode.REMOTE).checkHealth().fold(
                        onSuccess = { health ->
                            if (health.ok) {
                                container.preferencesStore.updateDataMode(AppDataMode.REMOTE)
                                _uiState.update {
                                    it.copy(
                                        isLoading = false,
                                        dataMode = AppDataMode.REMOTE,
                                        connectionState = ConnectionState.CONNECTED,
                                        connectionTestMessage = "Connected to ${health.service}.",
                                    )
                                }
                                container.webSocketClient.connect(validation.normalizedUrl) {
                                    container.credentialStore.getApiToken()
                                }
                                refreshAll()
                            } else {
                                _uiState.update {
                                    it.copy(
                                        isLoading = false,
                                        connectionState = ConnectionState.ERROR,
                                        connectionTestMessage = "Server responded without healthy status.",
                                    )
                                }
                            }
                        },
                        onFailure = { err ->
                            _uiState.update {
                                it.copy(
                                    isLoading = false,
                                    connectionState = ConnectionState.ERROR,
                                    connectionTestMessage = err.message ?: "Failed to connect to server.",
                                )
                            }
                        }
                    )
                }
            }
        }
    }

    fun switchToDemoMode() {
        viewModelScope.launch {
            container.webSocketClient.disconnect()
            container.preferencesStore.updateDataMode(AppDataMode.DEMO)
            _uiState.update {
                it.copy(
                    dataMode = AppDataMode.DEMO,
                    connectionState = ConnectionState.DEMO_MODE,
                    errorMessage = null,
                    statusBanner = "Demo Mode active. Simulated data only.",
                )
            }
            refreshAll()
        }
    }

    fun updateTheme(mode: AppThemeMode) {
        viewModelScope.launch {
            container.preferencesStore.updateTheme(mode)
            _uiState.update { it.copy(themeMode = mode) }
        }
    }

    fun updateLanguage(language: AppLanguage) {
        viewModelScope.launch {
            container.preferencesStore.updateLanguage(language)
            _uiState.update { it.copy(language = language) }
        }
    }

    fun updateAutoRefresh(enabled: Boolean) {
        viewModelScope.launch {
            container.preferencesStore.updateAutoRefresh(enabled)
            _uiState.update { it.copy(autoRefresh = enabled) }
        }
    }

    fun updateNotifications(enabled: Boolean) {
        viewModelScope.launch {
            container.preferencesStore.updateNotifications(enabled)
            _uiState.update { it.copy(notificationsEnabled = enabled) }
        }
    }

    fun dismissBanner() = _uiState.update { it.copy(statusBanner = null, errorMessage = null) }

    override fun onCleared() {
        container.webSocketClient.disconnect()
        refreshJob?.cancel()
        super.onCleared()
    }
}

class CuyaraViewModelFactory(private val container: AppContainer) : ViewModelProvider.Factory {
    @Suppress("UNCHECKED_CAST")
    override fun <T : ViewModel> create(modelClass: Class<T>): T {
        return CuyaraViewModel(container) as T
    }
}
