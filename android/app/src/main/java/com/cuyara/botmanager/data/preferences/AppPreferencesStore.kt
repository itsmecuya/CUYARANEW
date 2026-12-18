package com.cuyara.botmanager.data.preferences

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.cuyara.botmanager.data.model.AppDataMode
import com.cuyara.botmanager.data.model.AppLanguage
import com.cuyara.botmanager.data.model.AppThemeMode
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "cuyara_preferences")

data class AppPreferences(
    val serverUrl: String = "",
    val dataMode: AppDataMode = AppDataMode.DEMO,
    val themeMode: AppThemeMode = AppThemeMode.SYSTEM,
    val language: AppLanguage = AppLanguage.ID,
    val autoRefresh: Boolean = true,
    val notificationsEnabled: Boolean = true,
)

class AppPreferencesStore(private val context: Context) {

    val preferencesFlow: Flow<AppPreferences> = context.dataStore.data.map { prefs ->
        AppPreferences(
            serverUrl = prefs[KEY_SERVER_URL].orEmpty(),
            dataMode = runCatching { AppDataMode.valueOf(prefs[KEY_DATA_MODE] ?: "DEMO") }
                .getOrDefault(AppDataMode.DEMO),
            themeMode = runCatching { AppThemeMode.valueOf(prefs[KEY_THEME] ?: "SYSTEM") }
                .getOrDefault(AppThemeMode.SYSTEM),
            language = runCatching { AppLanguage.valueOf(prefs[KEY_LANGUAGE] ?: "ID") }
                .getOrDefault(AppLanguage.ID),
            autoRefresh = prefs[KEY_AUTO_REFRESH] ?: true,
            notificationsEnabled = prefs[KEY_NOTIFICATIONS] ?: true,
        )
    }

    suspend fun updateServerUrl(url: String) {
        context.dataStore.edit { it[KEY_SERVER_URL] = url.trim() }
    }

    suspend fun updateDataMode(mode: AppDataMode) {
        context.dataStore.edit { it[KEY_DATA_MODE] = mode.name }
    }

    suspend fun updateTheme(theme: AppThemeMode) {
        context.dataStore.edit { it[KEY_THEME] = theme.name }
    }

    suspend fun updateLanguage(language: AppLanguage) {
        context.dataStore.edit { it[KEY_LANGUAGE] = language.name }
    }

    suspend fun updateAutoRefresh(enabled: Boolean) {
        context.dataStore.edit { it[KEY_AUTO_REFRESH] = enabled }
    }

    suspend fun updateNotifications(enabled: Boolean) {
        context.dataStore.edit { it[KEY_NOTIFICATIONS] = enabled }
    }

    companion object {
        private val KEY_SERVER_URL = stringPreferencesKey("server_url")
        private val KEY_DATA_MODE = stringPreferencesKey("data_mode")
        private val KEY_THEME = stringPreferencesKey("theme_mode")
        private val KEY_LANGUAGE = stringPreferencesKey("language")
        private val KEY_AUTO_REFRESH = booleanPreferencesKey("auto_refresh")
        private val KEY_NOTIFICATIONS = booleanPreferencesKey("notifications_enabled")
    }
}
