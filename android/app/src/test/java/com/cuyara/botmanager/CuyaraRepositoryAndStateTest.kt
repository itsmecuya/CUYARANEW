package com.cuyara.botmanager

import com.cuyara.botmanager.data.model.BotProcessState
import com.cuyara.botmanager.data.remote.CuyaraWebSocketClient
import com.cuyara.botmanager.data.repository.MockBotRepository
import com.cuyara.botmanager.data.repository.MockPluginRepository
import com.cuyara.botmanager.data.repository.MockRepositoryStore
import com.cuyara.botmanager.data.security.SecurityValidators
import com.cuyara.botmanager.data.security.UrlValidationResult
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CuyaraRepositoryAndStateTest {

    @Test
    fun validateServerUrl_requiresHttpsInProduction() {
        val result = SecurityValidators.validateServerUrl("http://bot.example.com", allowCleartextDev = false)
        assertTrue(result is UrlValidationResult.Invalid)
    }

    @Test
    fun validateServerUrl_allowsHttpsAndNormalizesSlash() {
        val result = SecurityValidators.validateServerUrl("https://bot.example.com/", allowCleartextDev = false)
        assertEquals(UrlValidationResult.Valid("https://bot.example.com"), result)
    }

    @Test
    fun validateServerUrl_allowsLoopbackHttpOnlyInDev() {
        assertTrue(SecurityValidators.validateServerUrl("http://10.0.2.2:3001", allowCleartextDev = true) is UrlValidationResult.Valid)
        assertTrue(SecurityValidators.validateServerUrl("http://10.0.2.2:3001", allowCleartextDev = false) is UrlValidationResult.Invalid)
        assertTrue(SecurityValidators.validateServerUrl("https://user:pass@bot.example.com", allowCleartextDev = false) is UrlValidationResult.Invalid)
        assertTrue(SecurityValidators.validateServerUrl("https://bot.example.com/#frag", allowCleartextDev = false) is UrlValidationResult.Invalid)
    }

    @Test
    fun redactSensitiveLog_masksBearerTokenAndPairingCode() {
        val input = "Authorization Bearer sk_test_1234567890 pair=ABCD-1234 phone=628123456789"
        val out = SecurityValidators.redactSensitiveLog(input)
        assertFalse(out.contains("sk_test_1234567890"))
        assertFalse(out.contains("ABCD-1234"))
        assertTrue(out.contains("[REDACTED]"))
        assertTrue(out.contains("[REDACTED-CODE]"))
    }

    @Test
    fun mockBotRepository_marksResultsSimulatedAndUpdatesLifecycle() = runTest {
        val store = MockRepositoryStore()
        val repo = MockBotRepository(store)
        val stopRes = repo.stopBot().getOrThrow()
        assertTrue(stopRes.isSimulated)
        assertEquals(BotProcessState.STOPPED, repo.getStatus().getOrThrow().processState)
        val startRes = repo.startBot().getOrThrow()
        assertTrue(startRes.isSimulated)
        assertEquals(BotProcessState.RUNNING, repo.getStatus().getOrThrow().processState)
    }

    @Test
    fun mockPluginRepository_togglesEnabledStateLocally() = runTest {
        val store = MockRepositoryStore()
        val repo = MockPluginRepository(store)
        val target = repo.getPlugins().getOrThrow().first { it.id == "ai-gemini" }
        assertTrue(target.isEnabled)
        val disableRes = repo.disablePlugin("ai-gemini").getOrThrow()
        assertTrue(disableRes.isSimulated)
        assertFalse(repo.getPlugins().getOrThrow().first { it.id == "ai-gemini" }.isEnabled)
    }

    @Test
    fun exponentialBackoff_capsAtMax() {
        assertEquals(1_500L, CuyaraWebSocketClient.calculateBackoffMs(0))
        assertEquals(3_000L, CuyaraWebSocketClient.calculateBackoffMs(1))
        assertEquals(30_000L, CuyaraWebSocketClient.calculateBackoffMs(8))
    }
}
