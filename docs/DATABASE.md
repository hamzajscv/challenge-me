# Database

A single idempotent SQL migration, `backend/migrations/001_init.sql`, creates 31 tables. It is compatible with PostgreSQL 14+ and PGlite (embedded Postgres WASM), so local tests and production run the same schema language.

## Drivers

- **Local/test:** `DB_DRIVER=pglite`. Real Postgres SQL semantics, persisted at `backend/.data/db`, no external service or account.
- **Production:** `DB_DRIVER=postgres` with `DATABASE_URL=postgresql://…`. Uses the `pg` connection pool.

`npm run migrate` applies the migration. In production, run it as a deployment step before starting the server; it uses `CREATE TABLE IF NOT EXISTS` and is safe to replay.

## Core tables

| Group | Tables |
|---|---|
| Identity | `users`, `refresh_tokens` |
| Taxonomy | `categories`, `subcategories`, `challenge_templates` |
| Content | `challenges`, `challenge_versions`, `challenge_fingerprints` |
| User history | `user_challenge_history`, `participations` |
| Work | `submissions`, `submission_media`, `evaluations` |
| Economy | `point_transactions` |
| Competition | `competitions`, `competition_challenges`, `competition_participants`, `leaderboard_snapshots` |
| Recognition | `achievements`, `user_achievements` |
| Rewards | `reward_competitions`, `reward_allocations`, `reward_awards`, `payment_records` |
| Social | `notifications`, `notification_preferences`, `user_reports`, `moderation_actions` |
| Platform | `platform_settings`, `admin_audit_log`, `analytics_events` |

## Integrity rules

- Foreign keys on every reference; cascades only where history should not survive a deleted parent.
- `UNIQUE (idempotency_key)` on `point_transactions` prevents duplicate awards.
- `UNIQUE (user_id, challenge_id, event)` on history prevents duplicate presentation records.
- `UNIQUE (competition_id, position)` and `UNIQUE (competition_id, user_id)` on `reward_awards` prevent duplicate prize claims.
- `leaderboard_snapshots` has a unique competition key and is written once; finalization is idempotent and never rewrites an existing snapshot.
- Creative submissions remain `pending` until an admin evaluation writes a score and a point transaction.

## Backups

PGlite data lives in `backend/.data` — back up that directory (including `media/`). For PostgreSQL use the provider's automated backups plus periodic logical dumps (`pg_dump`). Verify a restore before relying on it.
