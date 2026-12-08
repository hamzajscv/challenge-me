package com.elvik.challengeme.ui.ads

import android.app.Activity
import android.util.Log
import com.google.android.gms.ads.MobileAds
import com.google.android.ump.ConsentInformation
import com.google.android.ump.ConsentRequestParameters
import com.google.android.ump.UserMessagingPlatform
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/**
 * Single owner of AdMob initialization and UMP consent.
 *
 * Flow: request consent info -> show form when required -> only then initialize
 * MobileAds and allow banner requests. If consent or initialization fails, the app
 * keeps working without ads ([canRequestAds] stays false and banners collapse).
 */
object AdsManager {
    private const val TAG = "AdsManager"

    private val _canRequestAds = MutableStateFlow(false)
    val canRequestAds: StateFlow<Boolean> = _canRequestAds

    private val _initialized = MutableStateFlow(false)
    val initialized: StateFlow<Boolean> = _initialized

    @Volatile
    private var consentRequested = false

    @Volatile
    private var adsEnabled = false

    fun requestConsent(activity: Activity) {
        if (consentRequested) return
        consentRequested = true
        try {
            val consentInformation = UserMessagingPlatform.getConsentInformation(activity)
            val params = ConsentRequestParameters
                .Builder()
                .setTagForUnderAgeOfConsent(false)
                .build()
            consentInformation.requestConsentInfoUpdate(
                activity,
                params,
                {
                    if (consentInformation.isConsentFormAvailable &&
                        consentInformation.consentStatus == ConsentInformation.ConsentStatus.REQUIRED
                    ) {
                        UserMessagingPlatform.loadAndShowConsentFormIfRequired(activity) { _ ->
                            enableAds(activity, consentInformation)
                        }
                    } else {
                        enableAds(activity, consentInformation)
                    }
                },
                { error ->
                    Log.w(TAG, "Consent info update failed (${error.errorCode}); continuing without personalized consent flow")
                    enableAds(activity, consentInformation)
                }
            )
        } catch (e: Exception) {
            Log.w(TAG, "Consent flow unavailable; ads remain disabled", e)
        }
    }

    private fun enableAds(activity: Activity, consentInformation: ConsentInformation) {
        if (adsEnabled) return
        adsEnabled = true
        try {
            Log.i(TAG, "Consent ready (status=${consentInformation.consentStatus}, canRequestAds=${consentInformation.canRequestAds()}); initializing MobileAds")
            MobileAds.initialize(activity.applicationContext) { _ ->
                _initialized.value = true
                // canRequestAds can flip true only after init/update completes — re-read it here.
                _canRequestAds.value = consentInformation.canRequestAds()
                Log.i(TAG, "MobileAds initialized; canRequestAds=${_canRequestAds.value}")
            }
            _canRequestAds.value = consentInformation.canRequestAds()
        } catch (e: Exception) {
            Log.w(TAG, "MobileAds initialization failed; app continues without ads", e)
            _initialized.value = false
            _canRequestAds.value = false
        }
    }
}
