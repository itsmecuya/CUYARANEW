package com.cuyara.botmanager.ui.navigation

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Dashboard
import androidx.compose.material.icons.outlined.Extension
import androidx.compose.material.icons.outlined.PowerSettingsNew
import androidx.compose.material.icons.outlined.ReceiptLong
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.cuyara.botmanager.data.model.AppLanguage
import com.cuyara.botmanager.ui.screens.ActivityLogsScreen
import com.cuyara.botmanager.ui.screens.BotControlScreen
import com.cuyara.botmanager.ui.screens.DashboardScreen
import com.cuyara.botmanager.ui.screens.PluginManagerScreen
import com.cuyara.botmanager.ui.screens.SettingsScreen
import com.cuyara.botmanager.ui.screens.WhatsAppConnectionScreen
import com.cuyara.botmanager.ui.viewmodel.CuyaraViewModel

sealed class CuyaraDestination(val route: String, val labelId: String, val labelEn: String, val icon: ImageVector) {
    data object Dashboard : CuyaraDestination("dashboard", "Beranda", "Dashboard", Icons.Outlined.Dashboard)
    data object BotControl : CuyaraDestination("control", "Kontrol", "Bot Control", Icons.Outlined.PowerSettingsNew)
    data object Plugins : CuyaraDestination("plugins", "Plugin", "Plugins", Icons.Outlined.Extension)
    data object Activity : CuyaraDestination("activity", "Aktivitas", "Activity", Icons.Outlined.ReceiptLong)
    data object Settings : CuyaraDestination("settings", "Setelan", "Settings", Icons.Outlined.Settings)
}

private val bottomDestinations = listOf(
    CuyaraDestination.Dashboard,
    CuyaraDestination.BotControl,
    CuyaraDestination.Plugins,
    CuyaraDestination.Activity,
    CuyaraDestination.Settings,
)

@Composable
fun CuyaraNavHost(viewModel: CuyaraViewModel) {
    val navController = rememberNavController()
    val backStack by navController.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()

    Scaffold(
        bottomBar = {
            if (currentRoute != "whatsapp") {
                NavigationBar {
                    bottomDestinations.forEach { dest ->
                        NavigationBarItem(
                            selected = currentRoute == dest.route,
                            onClick = {
                                navController.navigate(dest.route) {
                                    popUpTo(CuyaraDestination.Dashboard.route) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = { Icon(dest.icon, contentDescription = dest.labelEn) },
                            label = { Text(if (uiState.language == AppLanguage.ID) dest.labelId else dest.labelEn) },
                        )
                    }
                }
            }
        }
    ) { innerPadding ->
        NavHost(
            navController = navController,
            startDestination = CuyaraDestination.Dashboard.route,
            modifier = Modifier.padding(innerPadding),
        ) {
            composable(CuyaraDestination.Dashboard.route) {
                DashboardScreen(
                    state = uiState,
                    onRefresh = viewModel::refreshAll,
                    onOpenWhatsApp = { navController.navigate("whatsapp") },
                    onOpenControl = { navController.navigate(CuyaraDestination.BotControl.route) },
                )
            }
            composable(CuyaraDestination.BotControl.route) {
                BotControlScreen(
                    state = uiState,
                    onAction = viewModel::performBotAction,
                    onOpenWhatsApp = { navController.navigate("whatsapp") },
                )
            }
            composable("whatsapp") {
                WhatsAppConnectionScreen(
                    state = uiState,
                    onBack = {
                        viewModel.clearEphemeralPairing()
                        navController.popBackStack()
                    },
                    onRequestPairing = viewModel::requestWhatsAppPairing,
                    onReconnect = { viewModel.performBotAction("reconnect") },
                    onClearEphemeral = viewModel::clearEphemeralPairing,
                )
            }
            composable(CuyaraDestination.Plugins.route) {
                PluginManagerScreen(
                    state = uiState,
                    onSearchChange = viewModel::updatePluginSearch,
                    onCategoryChange = viewModel::updatePluginCategory,
                    onTogglePlugin = viewModel::togglePlugin,
                    onRefresh = viewModel::refreshAll,
                )
            }
            composable(CuyaraDestination.Activity.route) {
                ActivityLogsScreen(
                    state = uiState,
                    onLevelChange = viewModel::updateLogLevel,
                    onSearchChange = viewModel::updateLogSearch,
                    onRefresh = viewModel::refreshAll,
                    onClearLocal = viewModel::clearLocalLogs,
                )
            }
            composable(CuyaraDestination.Settings.route) {
                SettingsScreen(
                    state = uiState,
                    onSaveConnection = viewModel::saveConnectionSettings,
                    onTestConnection = { url, token -> viewModel.testRemoteConnection(url, token) },
                    onSwitchDemo = viewModel::switchToDemoMode,
                    onClearToken = viewModel::clearStoredToken,
                    onThemeChange = viewModel::updateTheme,
                    onLanguageChange = viewModel::updateLanguage,
                    onAutoRefreshChange = viewModel::updateAutoRefresh,
                    onNotificationsChange = viewModel::updateNotifications,
                )
            }
        }
    }
}
