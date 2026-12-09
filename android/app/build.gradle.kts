import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
    id("com.google.devtools.ksp")
}

val keystorePropertiesFile = rootProject.file("keystore.properties")
val keystoreProperties = Properties()
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(keystorePropertiesFile.inputStream())
}

// --- Environment-specific configuration (never hardcode production secrets) ---
// Debug builds talk to the local backend via the emulator alias 10.0.2.2.
// Release builds MUST use a public HTTPS URL, supplied at build time, e.g.:
//   gradlew assembleRelease -PapiBaseUrl=https://api.your-domain.com/api/v1/
// The default below is a non-routable placeholder so a release build can never
// silently ship pointing at a developer machine.
val releaseApiBaseUrl: String = (project.findProperty("apiBaseUrl") as String?)
    ?: "https://api.challengeme.invalid/api/v1/"
// AdMob: TEST identifiers for debug builds, PRODUCTION identifiers for release.
// Both remain overridable with -PadmobAppId / -PadmobBannerUnitId (e.g. for a staging build).
val testAdmobAppId = "ca-app-pub-3940256099942544~3347511713"
val testAdmobBannerUnitId = "ca-app-pub-3940256099942544/6300978111"
val prodAdmobAppId = "ca-app-pub-4163960691016316~4691482954"
val prodAdmobBannerUnitId = "ca-app-pub-4163960691016316/5575647224"
val debugAdmobAppId: String = (project.findProperty("admobAppIdDebug") as String?) ?: testAdmobAppId
val debugAdmobBannerUnitId: String = (project.findProperty("admobBannerUnitIdDebug") as String?) ?: testAdmobBannerUnitId
val releaseAdmobAppId: String = (project.findProperty("admobAppId") as String?) ?: prodAdmobAppId
val releaseAdmobBannerUnitId: String = (project.findProperty("admobBannerUnitId") as String?) ?: prodAdmobBannerUnitId

android {
    namespace = "com.elvik.challengeme"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.elvik.challengeme"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables { useSupportLibrary = true }
    }

    signingConfigs {
        if (keystorePropertiesFile.exists()) {
            create("release") {
                storeFile = rootProject.file(keystoreProperties.getProperty("storeFile"))
                storePassword = keystoreProperties.getProperty("storePassword")
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
            // Emulator backend via 10.0.2.2 by default. For a PHYSICAL device on the same
            // Wi-Fi, override with your PC's LAN IP, e.g. -PapiBaseUrlDebug=http://192.168.1.10:3000/api/v1/
            // Debug builds also use the debug source-set network security config that permits cleartext locally.
            buildConfigField(
                "String", "API_BASE_URL",
                "\"${(project.findProperty("apiBaseUrlDebug") as String?) ?: "http://10.0.2.2:3000/api/v1/"}\""
            )
            buildConfigField("String", "ADMOB_BANNER_UNIT_ID", "\"$debugAdmobBannerUnitId\"")
            manifestPlaceholders["admobAppId"] = debugAdmobAppId
        }
        release {
            isMinifyEnabled = true
            buildConfigField("String", "API_BASE_URL", "\"$releaseApiBaseUrl\"")
            buildConfigField("String", "ADMOB_BANNER_UNIT_ID", "\"$releaseAdmobBannerUnitId\"")
            manifestPlaceholders["admobAppId"] = releaseAdmobAppId
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = if (keystorePropertiesFile.exists()) signingConfigs.getByName("release") else signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    packaging {
        resources { excludes += "/META-INF/{AL2.0,LGPL2.1}" }
    }
}

// Fail release builds that would otherwise ship a development endpoint.
afterEvaluate {
    val localMarkers = listOf("10.0.2.2", "localhost", "127.0.0.1")
    val insecure = localMarkers.any { releaseApiBaseUrl.contains(it) } || !releaseApiBaseUrl.startsWith("https://")
    val allowLocal = (project.findProperty("allowInsecureLocalRelease") as String?)?.toBoolean() == true
    if (insecure && !allowLocal) {
        throw GradleException(
            "Release API_BASE_URL must be a public HTTPS URL, but was: $releaseApiBaseUrl. " +
                "Build with -PapiBaseUrl=https://your-public-host/api/v1/ (local testing override: -PallowInsecureLocalRelease=true)."
        )
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    androidTestImplementation(composeBom)

    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.6")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.6")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.6")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.navigation:navigation-compose:2.8.5")
    implementation("androidx.datastore:datastore-preferences:1.1.1")
    implementation("androidx.room:room-runtime:2.6.1")
    implementation("androidx.room:room-ktx:2.6.1")
    ksp("androidx.room:room-compiler:2.6.1")
    implementation("com.squareup.retrofit2:retrofit:2.11.0")
    implementation("com.squareup.retrofit2:converter-kotlinx-serialization:2.11.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("com.squareup.okhttp3:logging-interceptor:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("io.coil-kt:coil-compose:2.6.0")
    // Google Mobile Ads SDK + User Messaging Platform (consent).
    // 23.6.0: newest 23.x line; 24.x requires Kotlin 2.2 metadata (project is on Kotlin 2.0.21).
    implementation("com.google.android.gms:play-services-ads:23.6.0")
    implementation("com.google.android.ump:user-messaging-platform:3.2.0")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.9.0")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.6.1")
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-tooling")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
