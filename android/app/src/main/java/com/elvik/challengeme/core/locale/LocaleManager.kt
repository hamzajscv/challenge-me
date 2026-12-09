package com.elvik.challengeme.core.locale

import android.content.Context
import android.content.res.Configuration
import java.util.Locale

/**
 * In-app language selection. Arabic is the product default; English and French
 * are fully supported. The choice is stored locally and applied by wrapping the
 * Activity base context, which also flips the layout direction for RTL.
 */
object LocaleManager {
    private const val PREFS = "locale_prefs"
    private const val KEY = "language"

    const val ARABIC = "ar"
    const val ENGLISH = "en"
    const val FRENCH = "fr"
    const val DEFAULT = ARABIC

    fun current(context: Context): String =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY, DEFAULT)
            ?: DEFAULT

    fun set(context: Context, languageTag: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit().putString(KEY, languageTag).apply()
    }

    fun wrap(base: Context): Context {
        val locale = Locale.forLanguageTag(current(base))
        val config = Configuration(base.resources.configuration)
        config.setLocale(locale)
        config.setLayoutDirection(locale)
        return base.createConfigurationContext(config)
    }
}
