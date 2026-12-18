package com.cuyara.botmanager.data.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.net.URI
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Encrypts sensitive API tokens using Android Keystore AES-256-GCM.
 * Never logs raw tokens and avoids storing plaintext credentials in DataStore or SharedPreferences.
 */
class SecureCredentialStore(context: Context) {

    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun saveApiToken(token: String) {
        if (token.isBlank()) {
            clearApiToken()
            return
        }
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateSecretKey())
        val iv = cipher.iv
        val ciphertext = cipher.doFinal(token.trim().toByteArray(Charsets.UTF_8))

        prefs.edit()
            .putString(KEY_IV, Base64.encodeToString(iv, Base64.NO_WRAP))
            .putString(KEY_CIPHERTEXT, Base64.encodeToString(ciphertext, Base64.NO_WRAP))
            .apply()
    }

    fun getApiToken(): String? {
        val ivB64 = prefs.getString(KEY_IV, null) ?: return null
        val ctB64 = prefs.getString(KEY_CIPHERTEXT, null) ?: return null
        return runCatching {
            val iv = Base64.decode(ivB64, Base64.NO_WRAP)
            val ct = Base64.decode(ctB64, Base64.NO_WRAP)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateSecretKey(), GCMParameterSpec(GCM_TAG_LENGTH, iv))
            String(cipher.doFinal(ct), Charsets.UTF_8)
        }.getOrNull()
    }

    fun hasToken(): Boolean = !getApiToken().isNullOrBlank()

    fun clearApiToken() {
        prefs.edit().remove(KEY_IV).remove(KEY_CIPHERTEXT).apply()
    }

    private fun getOrCreateSecretKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        keyStore.getKey(KEY_ALIAS, null)?.let { return it as SecretKey }

        val keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        keyGen.init(spec)
        return keyGen.generateKey()
    }

    companion object {
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "cuyara_api_token_key"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val GCM_TAG_LENGTH = 128
        private const val PREFS_NAME = "cuyara_secure_vault"
        private const val KEY_IV = "token_iv"
        private const val KEY_CIPHERTEXT = "token_ct"
    }
}

sealed interface UrlValidationResult {
    data class Valid(val normalizedUrl: String) : UrlValidationResult
    data class Invalid(val reason: String) : UrlValidationResult
}

object SecurityValidators {
    private val TOKEN_REGEX = Regex("(?i)(bearer\\s+|token[\"']?\\s*[:=]\\s*[\"']?|api[_-]?key[\"']?\\s*[:=]\\s*[\"']?|password[\"']?\\s*[:=]\\s*[\"']?)([A-Za-z0-9._\\-+/=]{4,})")
    private val PHONE_REGEX = Regex("\\b(\\+?62|08)\\d{6,12}\\b")
    private val PAIRING_CODE_REGEX = Regex("\\b([A-Z0-9]{4}-[A-Z0-9]{4})\\b")

    fun validateServerUrl(rawUrl: String, allowCleartextDev: Boolean = false): UrlValidationResult {
        val trimmed = rawUrl.trim().trimEnd('/')
        if (trimmed.isEmpty()) {
            return UrlValidationResult.Invalid("Server URL cannot be empty.")
        }
        val uri = runCatching { URI(trimmed) }.getOrNull()
            ?: return UrlValidationResult.Invalid("Invalid URL format.")
        val scheme = uri.scheme?.lowercase()
        val host = uri.host?.lowercase()

        if (host.isNullOrBlank()) {
            return UrlValidationResult.Invalid("URL must include a valid host.")
        }

        if (!uri.userInfo.isNullOrBlank()) {
            return UrlValidationResult.Invalid("Embedded credentials in URL are not allowed.")
        }

        if (!uri.fragment.isNullOrBlank()) {
            return UrlValidationResult.Invalid("URL must not contain fragments.")
        }

        val isLoopback = host == "localhost" || host == "127.0.0.1" || host == "10.0.2.2"
        when (scheme) {
            "https" -> Unit
            "http" -> {
                if (!allowCleartextDev || !isLoopback) {
                    return UrlValidationResult.Invalid(
                        "HTTPS is required in production. HTTP is allowed only for local loopback testing in debug builds."
                    )
                }
            }
            else -> return UrlValidationResult.Invalid("Only HTTPS URLs are permitted.")
        }

        return UrlValidationResult.Valid(trimmed)
    }

    fun redactSensitiveLog(message: String): String {
        return message
            .replace(TOKEN_REGEX) { match -> "${match.groupValues[1]}[REDACTED]" }
            .replace(PAIRING_CODE_REGEX, "[REDACTED-CODE]")
            .replace(PHONE_REGEX) { match ->
                val v = match.value
                if (v.length >= 6) "${v.take(4)}****${v.takeLast(2)}" else "****"
            }
    }
}
