package com.elvik.challengeme.core.network

import android.content.Context
import android.util.Base64
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties

private val Context.tokenDataStore: DataStore<Preferences> by preferencesDataStore(name = "secure_tokens")

/** Tokens are encrypted with an Android Keystore key before being persisted. */
class SecureTokenStore(private val context: Context) {
    private val accessKey = stringPreferencesKey("access_token")
    private val refreshKey = stringPreferencesKey("refresh_token")
    private val keyAlias = "elvik_challenge_me_token_key"

    @Volatile
    private var cachedAccess: String? = null

    @Volatile
    private var cachedRefresh: String? = null

    fun accessToken(): String? = cachedAccess
    fun refreshToken(): String? = cachedRefresh

    private fun keyStore(): KeyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }

    private fun secretKey(): java.security.Key {
        val ks = keyStore()
        if (!ks.containsAlias(keyAlias)) {
            val spec = KeyGenParameterSpec.Builder(
                keyAlias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
            val generator = javax.crypto.KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
            generator.init(spec)
            generator.generateKey()
        }
        return ks.getKey(keyAlias, null) ?: throw IllegalStateException("Keystore key unavailable")
    }

    private fun encrypt(plain: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, secretKey())
        val iv = cipher.iv
        val data = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(iv + data, Base64.DEFAULT)
    }

    private fun decrypt(encoded: String): String? = try {
        val all = Base64.decode(encoded, Base64.DEFAULT)
        val iv = all.copyOfRange(0, 12)
        val data = all.copyOfRange(12, all.size)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, iv))
        String(cipher.doFinal(data), Charsets.UTF_8)
    } catch (e: Exception) {
        null
    }

    suspend fun load() {
        val prefs = context.tokenDataStore.data.first()
        cachedAccess = prefs[accessKey]?.let { decrypt(it) }
        cachedRefresh = prefs[refreshKey]?.let { decrypt(it) }
    }

    suspend fun save(access: String, refresh: String) {
        cachedAccess = access
        cachedRefresh = refresh
        context.tokenDataStore.edit { prefs ->
            prefs[accessKey] = encrypt(access)
            prefs[refreshKey] = encrypt(refresh)
        }
    }

    suspend fun saveAccessOnly(access: String) {
        cachedAccess = access
        context.tokenDataStore.edit { prefs -> prefs[accessKey] = encrypt(access) }
    }

    suspend fun clear() {
        cachedAccess = null
        cachedRefresh = null
        context.tokenDataStore.edit { it.clear() }
    }
}
