# CHALLENGE ME — ELVIK

A complete social competition platform: Android client (Kotlin + Jetpack Compose + Material 3), a server-authoritative Node.js/TypeScript/Fastify backend, a PostgreSQL-compatible relational schema and an owner web console.

> Status legend used throughout the documentation: **IMPLEMENTED**, **TESTED LOCALLY**, **NOT YET VERIFIED**, **BLOCKED**.

## Repository layout

```
android/    Android application (Kotlin, Compose, Navigation, Room, DataStore, Retrofit)
backend/    API server, domain services, migrations, seed content, admin web console, tests
docs/       Architecture, setup, engine, uniqueness, admin, deployment, testing, APK, security
```

## What is implemented

- Registration, login, logout, refresh-token rotation, scrypt password hashing, JWT access tokens, RBAC.
- 11 initial categories, 60+ subcategories and **145 validated seed challenges** across all initial categories.
- Challenge Engine with quality validation, structured generation, review queue, versioning, archiving and a provider interface.
- Per-user permanent challenge history (shown/opened/started/submitted/completed/skipped/expired) and multi-level duplicate detection.
- Server-authoritative quiz grading, creative submission review, auditable point ledger with idempotency.
- Weekly/monthly/daily/event competitions, server-time windows, frozen final leaderboard snapshots, tie rules.
- Achievement engine, notifications and preferences, public profiles, moderation and reports.
- Owner-managed prize competitions: budget, allocations, winner approval, payment records, explicit paid confirmation.
- Owner web dashboard at `/admin` (separate from the Android client, protected by backend RBAC).
- Multi-language UI resources: English, French, Arabic (with RTL support).
- Offline-aware Android repository with Room cache and honest offline banners.

## Quick start (local)

```powershell
# Backend
cd backend
npm install
$env:ADMIN_EMAIL = "owner@example.com"
$env:ADMIN_PASSWORD = "choose-a-long-random-password"
npm run seed
npm run dev          # http://localhost:3000 ; docs at /docs ; admin at /admin

# Tests
npm test

# Android
cd android
.\gradlew.bat :app:assembleDebug
```

The default local database is an embedded Postgres-compatible engine (PGlite) stored in `backend/.data/db`. For a real PostgreSQL server set `DB_DRIVER=postgres` and `DATABASE_URL`.

**The Android debug build points at `http://10.0.2.2:3000/api/v1/` (emulator only). There is no public HTTPS backend yet — see `docs/DEPLOYMENT.md`.**

## Verified status (this workspace)

- Backend: **17/17 automated tests pass**; server runs locally with `/health` and `/ready` green.
- Android: debug + signed release builds succeed; unit tests pass; login, Home, challenge detail, Categories and Leaderboard verified on the Android 37 emulator against the local backend.
- Phase 2: registration network error fixed (debug/release API + network-config separation, localized friendly errors, non-blocking startup); persistent **top** AdMob banner integrated with UMP consent and verified loading a test ad on the emulator — see `docs/ADMOB.md`. Production AdMob IDs + public HTTPS backend are still owner-supplied.
- Deliverable APK: `CHALLENGE-ME-1.0.0-release.apk` in the workspace root (signed with the local release keystore in `android/` — back it up, see `docs/APK_BUILD.md`).
- Physical-device AdMob production testing: **BLOCKED** on owner AdMob sign-in (test ads verified on emulator).

## Deployment (Phase 3)

The API is deployed on **Neon Functions** with a public HTTPS URL and a Neon PostgreSQL database:

- API: `https://br-late-meadow-bg3b26qb-api.compute.c-9.eu-central-1.aws.neon.tech`
- `/health` and `/ready`: green (VERIFIED IN PRODUCTION)
- Owner console: same URL + `/admin`
- The Android release APK is built against this URL and VERIFIED ON DEVICE (emulator): registration, login and challenge discovery work against the deployed backend.

See `docs/DEPLOYMENT.md` for the full deployment record and limitations (cold starts, ephemeral media storage, no push provider, AdMob test IDs).

## Key documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Backend setup & environment](docs/BACKEND_SETUP.md)
- [Database and migrations](docs/DATABASE.md)
- [API reference](docs/API.md)
- [Challenge engine](docs/CHALLENGE_ENGINE.md)
- [Challenge uniqueness](docs/UNIQUENESS.md)
- [Admin guide](docs/ADMIN_GUIDE.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Testing](docs/TESTING.md)
- [APK build](docs/APK_BUILD.md)
- [Security](docs/SECURITY.md)
