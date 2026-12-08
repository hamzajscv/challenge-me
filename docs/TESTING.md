# Testing

## Backend — executed locally

Command: `cd backend && npm test` (Node test runner with tsx, in-memory PGlite per suite, sequential execution).

**Result: 17/17 tests pass** (see `backend/test-all.log` for the captured run).

| Suite | Coverage |
|---|---|
| `auth.test.ts` | Validation, duplicate identity, reserved username, login failure, refresh rotation and replay rejection, logout, protected routes |
| `challenges.test.ts` | Per-user novelty across repeated requests, history after re-login, independent user histories, archived history retention, title/instruction/fingerprint/concept duplicate rejection, generation review |
| `competitions.test.ts` | Server-time activation, join rules, live rankings, finalization, frozen snapshot immutability, re-finalize behavior |
| `rewards.test.ts` | Draft privacy, budget validation, approval preconditions, idempotent approval, payment recording, paid-vs-unpaid distinction, no cross-user award leakage |
| `scoring.test.ts` | Server-side quiz grading, single point award, duplicate submission rejection, client score rejection, pending creative review, admin evaluation, achievement idempotency |
| `security.test.ts` | RBAC on admin routes, role escalation attempt, private media access, public profile privacy, suspension enforcement, health/readiness |

Critical scenario status: challenge uniqueness (verified), points (verified), competitions (verified), rewards (verified), security (verified).

## Android — executed locally and on emulator

- `:app:testDebugUnitTest` — passed (DTO/domain mapping, reward paid-status honesty, UI-state helpers).
- `:app:assembleDebug` and `:app:assembleRelease` — both **BUILD SUCCESSFUL**; release minified and signed, verified with `apksigner verify`.
- Emulator (`Medium_Phone_API_37.0`, Android 37) with the debug APK against the local backend at `10.0.2.2:3000`:
  - Auth screen renders; sign-in with a registered test account succeeds and lands on Home with live challenges (**VERIFIED ON DEVICE** — emulator).
  - Challenge detail screen renders objective/instructions/evaluation criteria/answer field from server data.
  - Categories tab lists all seeded categories with live challenge counts.
  - Leaderboard tab shows live weekly results (honest empty state for a new user).
  - Device testing found and fixed a real bug: cleartext HTTP to the emulator backend was blocked by network security policy. Fixed with a debug-source-set network config; release builds remain HTTPS-only.
- Not yet exercised on the emulator: media upload flow, quiz submission through the UI (covered by backend tests), Arabic/French runtime switching, physical-device install.

## Phase 2 verification (network fix + AdMob)

- **Registration through the UI** (the exact flow from the user screenshot): filled the register form on the emulator, submitted, landed on Home as the new user — **VERIFIED ON DEVICE (emulator)**. Logout returns to the auth screen; wrong password shows the backend's `Invalid credentials` (HTTP errors are now parsed from the API envelope instead of showing raw `HTTP 401` text; transport failures map to a localized “Could not reach the server…” message in EN/FR/AR).
- Session persistence verified across force-stop + reinstall (still signed in as the registered user).
- **Top banner:** UMP consent completed (`canRequestAds=true`), MobileAds initialized, adaptive test banner loaded (411×64) and rendered fixed at the top below the status bar on Home/Categories/Profile; exactly one load across tab switches (no reloads); correctly absent on auth screens and the challenge submission screen. Test ads only — production IDs not configured.
- Signed release rebuilt (3.52 MB) and verified with `apksigner`; release BuildConfig carries the HTTPS placeholder URL (guarded), debug carries `10.0.2.2`. Backend suite re-run: **17/17 pass**.

## Manual end-to-end script (after deployment)

1. Register two users; confirm separate discovery feeds.
2. Refresh both feeds; confirm no repeat.
3. Submit a quiz; confirm score and ledger entry; retry submission; confirm rejection.
4. Submit a creative task; confirm pending state; approve as owner; confirm points appear.
5. Join the active competition; finalize as owner after the window; confirm frozen results.
6. Configure prize allocations, approve winners, record a payment, mark paid; confirm unpaid winners still show "Not paid".
7. Suspend a user from the admin console; confirm their next API call is rejected.
