# Architecture — CHALLENGE ME

## Principles

1. The server is the only authority for points, scores, roles, competition windows, final rankings, prize approvals and payment status.
2. The Android client never calculates authoritative results and never holds privileged role logic.
3. Content is backend-driven so the owner can evolve the platform without shipping a new APK.
4. Every irreversible or auditable action is recorded in `admin_audit_log`.
5. No fake balances, fake payments, fake users or fabricated leaderboard rows.

## Android layers

```
ui/                  Compose screens, ViewModels, navigation, theme
domain/model/        UI-facing immutable models (no network or DB types)
data/model/          Kotlinx-serialization DTOs + request bodies
data/repository/     Remote/local coordination, offline fallback, mapping
data/local/          Room entities and DAOs (challenge cache, history)
core/network/        Retrofit, OkHttp auth interceptor + refresh authenticator, secure token store
core/session/        DataStore session, preferences and theme
di/AppContainer      Manual dependency injection and ViewModel factory
```

- Navigation Compose with a 5-tab bottom bar and secondary routes.
- Material 3 dark theme with a restrained gold accent; light theme available.
- English, French and Arabic string resources; `android:supportsRtl=true`.
- Access tokens are encrypted with an Android Keystore AES-GCM key before being written to DataStore.
- Discovery writes `shown` history on the server at presentation time; the client also records a local history entry for offline continuity.

## Backend modules

```
src/config.ts          Environment-derived configuration (no hardcoded secrets)
src/db/                PGlite/Postgres adapters, single SQL migration runner
src/domain/            Errors and semantic-similarity utilities
src/services/          Auth, challenge engine, scoring, competitions, rewards, engagement
src/routes/            Versioned HTTP routes (public, user, admin)
src/seed/              Categories, curated templates, quiz answer keys, generator provider
public/admin/          Owner web console (HTML/CSS/JS, no client-side privileges)
```

Business logic lives in services, not route handlers. All protected routes use an `onRequest` RBAC hook, which runs before body validation so unauthorized callers cannot probe validation details.

## Data flow examples

**Challenge discovery:** client → `GET /challenges` → server excludes every `shown` challenge for that user (plus semantic fallback) → records `shown` events transactionally → returns a DTO with no answer keys → client caches in Room.

**Quiz submission:** client sends answers only → server loads the hidden answer key, computes score and points in a transaction, writes one idempotent ledger row, updates participation/history, creates a notification → client receives points and a result, never the key.

**Competition finalization:** owner calls finalize → server computes rankings from the ledger within the frozen window, records suspicious activity for review (no automatic punishment), inserts an immutable snapshot → later reads always use that snapshot.
