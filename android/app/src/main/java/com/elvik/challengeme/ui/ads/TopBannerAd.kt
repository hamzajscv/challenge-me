package com.elvik.challengeme.ui.ads

import android.view.View
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.elvik.challengeme.BuildConfig
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.LoadAdError

/**
 * Persistent horizontal banner fixed at the TOP of the main app layout.
 *
 * - One instance lives above the NavHost (see AppNavigation), so navigating between
 *   main screens does not recreate it or re-request ads.
 * - Uses anchored adaptive banner sizing for the current screen width/orientation.
 * - Collapses to zero height until an ad actually loads, and on load failure:
 *   the app simply continues without an ad strip (no broken empty UI).
 * - Never requests an ad before UMP consent allows it and the SDK is initialized.
 */
@Composable
fun TopBannerAd(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val canRequestAds by AdsManager.canRequestAds.collectAsStateWithLifecycle()
    val initialized by AdsManager.initialized.collectAsStateWithLifecycle()
    if (!canRequestAds || !initialized) return

    val widthDp = LocalConfiguration.current.screenWidthDp
    var loaded by remember { mutableStateOf(false) }
    var loadRequested by remember { mutableStateOf(false) }
    var bannerHeightDp by remember(widthDp) { mutableStateOf(0) }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(if (loaded) bannerHeightDp.dp else 0.dp),
        contentAlignment = Alignment.Center
    ) {
        AndroidView(
            modifier = Modifier.wrapContentWidth(),
            factory = { ctx ->
                val adSize = adaptiveBannerSize(ctx, widthDp)
                bannerHeightDp = adSize.height
                AdView(ctx).apply {
                    setAdUnitId(BuildConfig.ADMOB_BANNER_UNIT_ID)
                    setAdSize(adSize)
                    adListener = object : AdListener() {
                        override fun onAdLoaded() {
                            loaded = true
                            visibility = View.VISIBLE
                            android.util.Log.i("TopBannerAd", "Banner loaded (${adSize.width}x${adSize.height})")
                        }

                        override fun onAdFailedToLoad(error: LoadAdError) {
                            loaded = false
                            visibility = View.GONE
                            android.util.Log.w("TopBannerAd", "Banner failed to load code=${error.code} domain=${error.domain} message=${error.message}")
                        }
                    }
                    visibility = View.GONE
                }
            },
            update = { adView ->
                if (!loadRequested) {
                    loadRequested = true
                    adView.loadAd(AdRequest.Builder().build())
                }
            }
        )
    }
}

private fun adaptiveBannerSize(context: android.content.Context, widthDp: Int): AdSize =
    if (widthDp > 0) {
        AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(context, widthDp)
    } else {
        AdSize.BANNER
    }
