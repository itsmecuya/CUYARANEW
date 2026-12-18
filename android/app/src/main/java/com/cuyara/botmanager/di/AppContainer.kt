package com.cuyara.botmanager.di

import android.content.Context
import com.cuyara.botmanager.BuildConfig
import com.cuyara.botmanager.data.model.AppDataMode
import com.cuyara.botmanager.data.preferences.AppPreferencesStore
import com.cuyara.botmanager.data.remote.CuyaraApiService
import com.cuyara.botmanager.data.remote.CuyaraWebSocketClient
import com.cuyara.botmanager.data.repository.BotRepository
import com.cuyara.botmanager.data.repository.LogsRepository
import com.cuyara.botmanager.data.repository.MetricsRepository
import com.cuyara.botmanager.data.repository.MockBotRepository
import com.cuyara.botmanager.data.repository.MockLogsRepository
import com.cuyara.botmanager.data.repository.MockMetricsRepository
import com.cuyara.botmanager.data.repository.MockPluginRepository
import com.cuyara.botmanager.data.repository.MockRepositoryStore
import com.cuyara.botmanager.data.repository.MockWhatsAppRepository
import com.cuyara.botmanager.data.repository.PluginRepository
import com.cuyara.botmanager.data.repository.RemoteBotRepository
import com.cuyara.botmanager.data.repository.RemoteLogsRepository
import com.cuyara.botmanager.data.repository.RemoteMetricsRepository
import com.cuyara.botmanager.data.repository.RemotePluginRepository
import com.cuyara.botmanager.data.repository.RemoteWhatsAppRepository
import com.cuyara.botmanager.data.repository.WhatsAppRepository
import com.cuyara.botmanager.data.security.SecureCredentialStore
import com.cuyara.botmanager.data.security.SecurityValidators
import com.cuyara.botmanager.data.security.UrlValidationResult
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.serialization.json.Json
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.util.concurrent.TimeUnit

class AppContainer(context: Context) {
    val applicationScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    val preferencesStore = AppPreferencesStore(context)
    val credentialStore = SecureCredentialStore(context)

    private val json = Json {
        ignoreUnknownKeys = true
        coerceInputValues = true
    }

    private val authInterceptor = Interceptor { chain ->
        val builder = chain.request().newBuilder()
        credentialStore.getApiToken()?.takeIf { it.isNotBlank() }?.let { token ->
            builder.header("Authorization", "Bearer $token")
        }
        builder.header("Accept", "application/json")
        chain.proceed(builder.build())
    }

    // Strict SSL verification enabled by default; no trust-all managers permitted.
    val okHttpClient: OkHttpClient = OkHttpClient.Builder()
        .addInterceptor(authInterceptor)
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .build()

    val webSocketClient = CuyaraWebSocketClient(okHttpClient, json, applicationScope)

    @Volatile
    private var currentBaseUrl: String = "https://placeholder.invalid/"

    @Volatile
    private var cachedApi: CuyaraApiService? = null

    fun configureRemoteBaseUrl(rawUrl: String): UrlValidationResult {
        val result = SecurityValidators.validateServerUrl(
            rawUrl = rawUrl,
            allowCleartextDev = BuildConfig.ALLOW_CLEARTEXT_DEV
        )
        if (result is UrlValidationResult.Valid) {
            val withSlash = result.normalizedUrl.trimEnd('/') + "/"
            if (withSlash != currentBaseUrl) {
                currentBaseUrl = withSlash
                cachedApi = null
            }
        }
        return result
    }

    private fun apiService(): CuyaraApiService {
        cachedApi?.let { return it }
        val built = Retrofit.Builder()
            .baseUrl(currentBaseUrl)
            .client(okHttpClient)
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
            .build()
            .create(CuyaraApiService::class.java)
        cachedApi = built
        return built
    }

    private val mockStore = MockRepositoryStore()

    fun botRepository(mode: AppDataMode): BotRepository =
        if (mode == AppDataMode.REMOTE) RemoteBotRepository(::apiService) else MockBotRepository(mockStore)

    fun whatsappRepository(mode: AppDataMode): WhatsAppRepository =
        if (mode == AppDataMode.REMOTE) RemoteWhatsAppRepository(::apiService) else MockWhatsAppRepository(mockStore)

    fun pluginRepository(mode: AppDataMode): PluginRepository =
        if (mode == AppDataMode.REMOTE) RemotePluginRepository(::apiService) else MockPluginRepository(mockStore)

    fun logsRepository(mode: AppDataMode): LogsRepository =
        if (mode == AppDataMode.REMOTE) RemoteLogsRepository(::apiService) else MockLogsRepository(mockStore)

    fun metricsRepository(mode: AppDataMode): MetricsRepository =
        if (mode == AppDataMode.REMOTE) RemoteMetricsRepository(::apiService) else MockMetricsRepository(mockStore)
}
