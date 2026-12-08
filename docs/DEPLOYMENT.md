# Deployment status and guide

## Current status — BLOCKED on owner credentials

**NOT DEPLOYED.** No public HTTPS backend, production database or cloud account was available in this environment. The Android debug build currently uses the emulator-only address `http://10.0.2.2:3000/api/v1/`. A local server was started and tested at `http://127.0.0.1:3000`, but that is not a production URL and must not ship as a production APK.

Nothing in this document should be read as a claim that a remote deployment, remote migration or production health check succeeded.

## What is ready for deployment

- Fastify server with `/health` and `/ready`; readiness checks the database and schema.
- PostgreSQL driver (`DB_DRIVER=postgres`, `DATABASE_URL`) and one idempotent SQL migration.
- Environment-based secrets; production refuses to start without `JWT_SECRET`.
- CORS origins config, rate limiting, centralized errors and request logging without secret values.
- OpenAPI documentation at `/docs`.

## Steps requiring an account (owner action)

1. Create a PostgreSQL database on a host with a free tier that fits the workload (verify current storage/row/egress limits before choosing; do not assume unlimited). Copy the connection string.
2. Create a Node host (container or PaaS) with a public HTTPS URL and set the environment variables from `docs/BACKEND_SETUP.md`:
   `NODE_ENV=production`, `JWT_SECRET=<strong random>`, `DB_DRIVER=postgres`, `DATABASE_URL=<provided>`, `PUBLIC_BASE_URL=https://<your-host>`, `CORS_ORIGINS=https://<your-host>`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
3. Run `npm run build`, then `npm run migrate`, then `npm run seed` against the production database using the same `DATABASE_URL`. Confirm `GET /ready` returns `{"ready":true}` and `GET /health` reports `database: postgres`.
4. Set `BuildConfig.API_BASE_URL` in `android/app/build.gradle.kts` to `https://<your-host>/api/v1/`, rebuild the release APK, and run an end-to-end check on a device over the public network.
5. Configure backups on the database host and verify a restore.

## Verification checklist (only after the above)

- [ ] Public HTTPS URL responds to `/health` and `/ready`
- [ ] Migrations applied to the production database
- [ ] Android production build contains no `localhost`, `127.0.0.1`, `10.0.2.2` or temporary IP
- [ ] Login works against the public URL from a device
- [ ] Admin console reachable and RBAC enforced
- [ ] Real payment status workflow tested with owner-managed records

Until these boxes are checked, mark deployment as **NOT YET VERIFIED**.
