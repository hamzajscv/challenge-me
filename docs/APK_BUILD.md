# APK build

## Toolchain used in this workspace

- JDK 21 at `C:\Users\Administrator\.jdks\jbr-21.0.11`
- Android SDK at `C:\Users\Administrator\AppData\Local\Android\Sdk` (platforms 35/36/37, build-tools)
- Gradle 8.11.1 wrapper in `android/`
- AGP 8.7.3, Kotlin 2.0.21, Compose BOM 2024.12.01, Room 2.6.1

## Commands

```powershell
cd android
$env:JAVA_HOME = 'C:\Users\Administrator\.jdks\jbr-21.0.11'
.\gradlew.bat :app:assembleDebug
.\gradlew.bat :app:assembleRelease
```

- Debug output: `android/app/build/outputs/apk/debug/app-debug.apk`
- Release output: `android/app/build/outputs/apk/release/app-release.apk`

## Signing

Release signing is configured from `android/keystore.properties` (local, never commit):

```
storeFile=../release-keystore.jks
storePassword=<your password>
keyAlias=challenge-me
keyPassword=<your password>
```

Generate a keystore with `keytool -genkeypair -v -keystore release-keystore.jks -alias challenge-me -keyalg RSA -keysize 2048 -validity 10000`.

A release keystore was generated locally for this delivery (`android/release-keystore.jks`, alias `challenge-me`, SHA-256 `73e8333473eb3a8bd8fdfbcc4eb9fd6c03f6dd3f97a7ee258480b93299137dbb`) and `android/keystore.properties` points to it. Both files are git-ignored and must be handled as secrets: **back them up securely now** — losing this keystore means no future update can be installed over this app. If a different production key is preferred (e.g. Play App Signing), replace these files before publishing; the APK in the workspace root is signed with the local key described above, verified with `apksigner verify --print-certs`.

## Pre-release checklist

- [ ] `API_BASE_URL` is a real public HTTPS URL (no localhost/10.0.2.2)
- [ ] Version code/name bumped
- [ ] Production signing keystore configured and backed up securely
- [ ] No debug-only logging of tokens
- [ ] Installed and smoke-tested on a device/emulator
