package com.cuyara.botmanager

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.cuyara.botmanager.data.model.AppThemeMode
import com.cuyara.botmanager.ui.navigation.CuyaraNavHost
import com.cuyara.botmanager.ui.theme.CuyaraTheme
import com.cuyara.botmanager.ui.viewmodel.CuyaraViewModel
import com.cuyara.botmanager.ui.viewmodel.CuyaraViewModelFactory

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as CuyaraApp).container

        setContent {
            val vm: CuyaraViewModel = viewModel(factory = CuyaraViewModelFactory(container))
            val uiState by vm.uiState.collectAsStateWithLifecycle()

            val useDarkTheme = when (uiState.themeMode) {
                AppThemeMode.SYSTEM -> isSystemInDarkTheme()
                AppThemeMode.LIGHT -> false
                AppThemeMode.DARK -> true
            }

            CuyaraTheme(darkTheme = useDarkTheme) {
                CuyaraNavHost(viewModel = vm)
            }
        }
    }
}
