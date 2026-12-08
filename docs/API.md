# API reference

Base path: `/api/v1`. All responses use:

```json
{ "success": true, "data": { }, "meta": { } }
{ "success": false, "error": { "code": "FORBIDDEN", "message": "…", "details": null } }
```

Bearer tokens are JWT access tokens (15 minutes); refresh tokens are random 256-bit values stored as SHA-256 hashes server-side and rotated on every refresh. Full interactive documentation is served at `/docs`.

## Public

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/register` | Create account |
| POST | `/auth/login` | Sign in |
| POST | `/auth/refresh` | Rotate session |
| POST | `/auth/logout` | Revoke refresh token |
| GET | `/categories` | Categories and subcategories |
| GET | `/competitions`, `/competitions/:id` | Competition catalog |
| GET | `/leaderboard?type=weekly\|monthly\|allTime\|category\|competition` | Rankings |
| GET | `/rewards` | Published/approved/paid prize competitions only |

## Authenticated

| Method | Path | Purpose |
|---|---|---|
| GET/PATCH/DELETE | `/me` | Profile read/update/account deletion |
| GET | `/users/:username` | Public profile (no email or private fields) |
| GET | `/challenges` | Unseen challenge discovery with pagination cursor |
| GET | `/challenges/:id` | Details; quiz answers are never included |
| POST | `/challenges/:id/open`, `/start`, `/submit`, `/skip` | Participation lifecycle |
| POST | `/challenges/:id/progress` | Save progress |
| POST | `/media` | Multipart upload (validated type and size) |
| GET | `/media/:id` | Owner/admin-only download |
| GET | `/me/history`, `/me/points`, `/me/submissions`, `/me/awards`, `/me/rank` | Personal records |
| GET | `/achievements` | Achievement catalog with unlock state |
| GET/POST | `/notifications`, `/notifications/:id/read`, `/notifications/read-all` | In-app notifications |
| GET/PUT | `/notification-preferences` | Preferences (push is off unless configured) |
| POST | `/reports` | Report a user, submission or challenge |
| POST | `/competitions/:id/join` | Join an active competition |
| GET | `/competitions/:id/challenges` | Eligible unseen challenges |

## Administrator (backend-enforced)

`/admin/users`, `/admin/challenges`, `/admin/categories`, `/admin/generate`, `/admin/review`, `/admin/competitions`, `/admin/submissions`, `/admin/rewards`, `/admin/reports`, `/admin/analytics`, `/admin/audit` and their action endpoints.

A normal user receives **403** on every admin route. Authorization is evaluated in an `onRequest` hook before request validation.

## Rejected client input

The submission schema is strict: `clientScore`, `score`, `points`, `role`, `rank` and similar fields are rejected with `VALIDATION_ERROR`. Even if a field reached a service, scores and awards are recomputed on the server.
