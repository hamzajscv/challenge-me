# Backend setup

## Requirements

- Node.js 22+ (tested with Node 24.21.0)
- npm 11+ (works through `npm.cmd` on Windows if PowerShell script policy blocks `npm.ps1`)

## Install

```powershell
cd backend
cmd /c "npm install"
npm run build
npm run migrate
npm run seed
```

`npm run seed` is idempotent: categories, achievements, challenges and current weekly/monthly competitions are created only when missing. Seeding 145 curated challenges takes a few seconds on the embedded engine.

## Starting the server

```powershell
$env:ADMIN_EMAIL = "owner@example.com"
$env:ADMIN_PASSWORD = "a-long-random-password"
npm run dev
```

On first start, a random development JWT signing secret is generated and stored in `backend/.data/dev-jwt-secret` with owner-only file permissions. **Production requires `JWT_SECRET`.**

If `ADMIN_EMAIL`/`ADMIN_PASSWORD` are present at startup, the owner account is created automatically (or upgraded to admin). You can also run `npm run admin:create` with those variables.

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | HTTP port |
| `HOST` | `0.0.0.0` | Bind address |
| `NODE_ENV` | `development` | `production` requires `JWT_SECRET` |
| `JWT_SECRET` | generated locally in dev | HS256 signing key |
| `DB_DRIVER` | `pglite` | `pglite` (embedded) or `postgres` |
| `DATABASE_URL` | — | Required for `DB_DRIVER=postgres` |
| `DATA_DIR` | `backend/.data` | Embedded DB, media and dev secret location |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | empty | Owner bootstrap credentials |
| `ADMIN_DISPLAY_NAME` | `Platform Owner` | Owner display name |
| `PUBLIC_BASE_URL` | derived from PORT | Base URL in OpenAPI docs |
| `CORS_ORIGINS` | `*` | Comma-separated origins; use explicit origins in production |
| `MAX_UPLOAD_BYTES` | `12582912` (12 MiB) | Upload size limit |
| `SEED_ON_START` | `true` | Set `false` to skip seeding on server start |

Never commit real credentials. Use a secret manager or host environment settings in production.

## Endpoints of interest

- `GET /health`, `GET /ready`
- `GET /docs` (OpenAPI/Swagger UI)
- `GET /admin` (owner web console)
- `GET /api/v1` (API index)
