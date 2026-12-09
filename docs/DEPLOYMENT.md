# Deployment

## Current status

| Item | Value | Status |
|---|---|---|
| Backend host | Neon Functions (serverless, long-running Node.js 24) | DEPLOYED |
| Public HTTPS API | `https://br-late-meadow-bg3b26qb-api.compute.c-9.eu-central-1.aws.neon.tech` | VERIFIED IN PRODUCTION |
| Database | Neon PostgreSQL 18.7 (Frankfurt, `challenge-me` project) | DEPLOYED, migrations verified (31 tables) |
| Android release APK | Built with the URL above | VERIFIED ON DEVICE (emulator) |

`/health` reports `{"status":"ok","database":"postgres"}` and `/ready` reports `{"ready":true,"tableCount":31}` on the public URL.

## Architecture

- The Fastify API runs as a **Neon Function** (`backend/functions-src/api.js`) on the production branch, next to the database. The entry adapts Fetch requests to Fastify's `inject`, so every route, validator, auth hook and admin endpoint is reused unchanged.
- `DATABASE_URL` is injected by Neon from the linked branch. Other secrets are function environment variables set at deploy time.
- Owner console: `https://<function-url>/admin` (served from embedded assets, so it works without a filesystem).

## Redeploying

```powershell
cd backend
npm run build
$env:NEON_API_KEY = "<Neon API key>"
$env:PATH = "C:\Users\Administrator\Desktop\chalange\tools\node-v22.23.5-win-x64;$env:PATH"
neon functions deploy api --src functions-src/api.js --runtime nodejs24 --wait `
  --env "NODE_ENV=production" --env "DB_DRIVER=postgres" --env "JWT_SECRET=<secret>" `
  --env "ADMIN_EMAIL=<owner email>" --env "ADMIN_PASSWORD=<owner password>" `
  --env "ADMIN_DISPLAY_NAME=ELVIK Owner" --env "DATA_DIR=/tmp/challenge-me" `
  --env "CORS_ORIGINS=*" --env "SEED_ON_START=false"
```

The project is linked via `backend/.neon` (git-ignored). Production secrets live only in the owner's protected local file `%USERPROFILE%\.challenge-me\production.env` and in the function configuration - never in this repository.

## Android

```powershell
cd android
$env:JAVA_HOME = 'C:\Users\Administrator\.jdks\jbr-21.0.11'
.\gradlew.bat :app:assembleRelease "-PapiBaseUrl=https://br-late-meadow-bg3b26qb-api.compute.c-9.eu-central-1.aws.neon.tech/api/v1/"
```

The release build refuses non-HTTPS or local URLs. Debug builds default to the emulator backend `http://10.0.2.2:3000/api/v1/` (override with `-PapiBaseUrlDebug=http://<LAN-IP>:3000/api/v1/` for a physical device on the same Wi-Fi).

## Known limitations of this deployment

- **Cold starts:** the Neon function scales to zero; the first request after idle takes a few seconds. Render's free tier was rejected because it demanded card verification even for $0 instances; Koyeb requires a card and a paid plan for new accounts.
- **Media storage is ephemeral:** uploaded files live on the function's local filesystem (`/tmp`). Durable media needs object storage (e.g. Neon Object Storage) - not yet configured.
- **Push notifications:** no FCM provider is connected. In-app notifications work; push does not exist yet.
- **AdMob:** production IDs are not configured (account not signed in); the app uses Google test IDs.
- OpenAPI UI (`/docs`) is not served in production (serverless bundle has no Swagger UI assets); the API itself is fully documented in `docs/API.md`.
