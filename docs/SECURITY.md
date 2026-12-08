# Security notes

## Implemented

- Passwords: per-user random salt, `scrypt(N=32768,r=8,p=1)`, constant-time verification. No plaintext storage or logging.
- Access tokens: HS256 JWT, 15-minute lifetime, issuer/audience checks. Refresh tokens: 256-bit random, SHA-256 hashed at rest, rotated and revoked on use.
- Android: token values encrypted with AES-GCM using an Android Keystore key before DataStore persistence; public profiles never expose email; media downloads verify ownership or admin role.
- Authorization: role stored server-side; route-level `onRequest` RBAC before validation; all admin operations audited.
- Validation: Zod schemas on every important input; submission schema is strict and rejects client-supplied scores/points/role fields.
- Competition integrity: server time windows, server-side grading, idempotent ledger keys, frozen result snapshots, suspicious activity recorded for review but never auto-punished.
- Rewards: two-step payment attestation (record real reference → mark paid); no fabricated transaction IDs, balances or confirmations.
- Uploads: MIME allowlist, size limit, private disk storage outside the APK, owner checks on download.
- Rate limiting, CORS configuration, centralized errors; production refuses to start without `JWT_SECRET`.

## Not implemented / requires care

- No push notification provider is connected. Preferences exist, but `push_enabled` does not imply delivery; the app works without push.
- No payment provider integration. Owner-managed manual recording is honest but requires owner diligence and audit review.
- No optional AI provider is wired; the interface exists and the core never depends on one.
- HTTPS termination and secret storage depend on the chosen deployment host (see `docs/DEPLOYMENT.md`).
- Root/jailbreak detection, certificate pinning, and device attestation are future hardening items.

## Threat notes

Compromising the Android client cannot grant admin rights, award points, change rankings, approve prizes or mark rewards paid: all those decisions occur on the server with database constraints. Replay of a consumed refresh token fails due to rotation and revocation. Duplicate submissions are rejected by a unique `(user, challenge, attempt)` constraint plus explicit checks.
