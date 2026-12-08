# Owner console guide

Open `https://<your-backend>/admin` (locally `http://localhost:3000/admin`) and sign in with the owner account. The UI is a separate web dashboard; every action calls the protected API, so hiding a button is never the security boundary.

## Sections

- **Overview:** real aggregate analytics from database queries and health status.
- **Categories:** create/update categories (id slug, localized names, icon, sort order, active flag).
- **Challenges:** list/filter, create a validated challenge, archive (history is preserved).
- **Generation:** generate structured candidates for a category; review rejections before publishing.
- **Competitions:** create weekly/monthly/daily/event competitions with server-time windows and eligible challenges; finalize ended competitions once (results freeze permanently).
- **Submissions:** review pending creative work; evaluate with a 0–1 score and note; hide inappropriate content.
- **Rewards:** create a prize competition with a budget and per-position allocations; publish; approve winners from the frozen Top 10; record a real payment reference; then explicitly mark an award paid.
- **Users:** search, suspend and restore accounts with a recorded reason.
- **Reports:** review and resolve user/submission reports.
- **Audit:** review all administrative actions with actor and timestamp.

## Prize integrity rules

- `draft` rewards are never returned by public endpoints.
- Winners can only be approved after competition finalization; approval is idempotent.
- Marking paid requires a previously recorded payment reference with a real value. The API never invents a transaction ID or payment confirmation.
- Points and prizes are distinct: a paid prize does not alter points and points cannot be cashed out.

## Content workflow

1. Add categories/subcategories.
2. Curate or generate challenges; generated candidates land in review.
3. Publish reviewed content; check duplicates before approving a near-variant.
4. Schedule competitions and attach eligible challenges.
5. At the end of the period, finalize, review suspicious-activity flags, then approve prize winners.
