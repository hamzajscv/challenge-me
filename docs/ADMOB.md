# AdMob — persistent top banner

## Integration status

- **IMPLEMENTED + VERIFIED ON EMULATOR (test ads).** Google Mobile Ads SDK `com.google.android.gms:play-services-ads:23.6.0` (24.x requires Kotlin 2.2 metadata; project is Kotlin 2.0.21) and UMP `com.google.android.ump:user-messaging-platform:3.2.0`.
- Production AdMob IDs are **not configured** — test IDs are used everywhere until the owner supplies real ones. Real (production) ads are therefore **NOT YET VERIFIED**.

## Placement

One reusable component, `TopBannerAd` (`ui/ads/TopBannerAd.kt`), rendered once above the `NavHost` in `AppNavigation`, below the status-bar inset. Because it lives outside the per-screen scaffolds:

- It stays fixed while screen content scrolls.
- Navigating between main screens does **not** recreate it or re-request ads (verified: exactly one `Banner loaded` log line across tab switches).
- Anchored adaptive banner size for the current width/orientation (`AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize`), horizontally centered, never cropped/distorted.
- Collapses to zero height until an ad loads, and on load failure the app simply continues without it (no broken strip, no fake impressions).

Shown on: Home, Categories, Compete, Leaderboard, Profile, category discovery, Rewards, Notifications, History, Achievements, Settings, Help, Legal.
Hidden on: Login/Register (auth branch never renders the banner), challenge detail/submission flow.

## Loading & consent flow

`AdsManager` (`ui/ads/AdsManager.kt`) owns the lifecycle:

1. `MainActivity` requests UMP consent info once via `ConsentInformation`.
2. If a form is required, `UserMessagingPlatform.loadAndShowConsentFormIfRequired` presents the official Google consent form.
3. Only after consent resolution does it call `MobileAds.initialize` and set `canRequestAds` (re-read on init completion — capturing it earlier was a real bug found in testing, which left the banner permanently hidden).
4. `TopBannerAd` requests an ad only when consent allows it **and** initialization completed. Any failure (consent, init, network, no fill) leaves the app fully functional without ads.

No extra permissions were added beyond the existing `INTERNET` / `ACCESS_NETWORK_STATE`. Test ads only were clicked/viewed during development; never click ads programmatically.

## Configuration (production IDs)

IDs are injected at build time — never hardcode real IDs in source:

```powershell
# Debug (defaults: Google TEST ids) — emulator/backend 10.0.2.2
.\gradlew.bat :app:assembleDebug

# Release with OWNER-SUPPLIED production values:
.\gradlew.bat :app:assembleRelease `
  -PapiBaseUrl=https://YOUR-PUBLIC-API-HOST/api/v1/ `
  -PadmobAppId=ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY `
  -PadmobBannerUnitId=ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ
```

| Property | Default (test) | Owner must supply |
|---|---|---|
| `admobAppId` | `ca-app-pub-3940256099942544~3347511713` | Real AdMob App ID from console |
| `admobBannerUnitId` | `ca-app-pub-3940256099942544/6300978111` | Real top-banner ad unit ID |
| `apiBaseUrl` | `https://api.challengeme.invalid/api/v1/` (release) | Public HTTPS backend URL |

The release build **fails by design** if the API URL is non-HTTPS or a local address (override only via `-PallowInsecureLocalRelease=true` for local testing). Debug keeps `http://10.0.2.2:3000/api/v1/` with the debug-source-set cleartext config; release keeps the main HTTPS-only network config.

## To go live with real ads

1. Create the AdMob app + a banner ad unit in the AdMob console; copy the two IDs above.
2. Confirm app-ads.txt / privacy policy URL requirements in the console for your package `com.elvik.challengeme`.
3. Rebuild release with the properties above and verify a real fill on a physical device (never click your own ads repeatedly — invalid traffic can suspend the account).
