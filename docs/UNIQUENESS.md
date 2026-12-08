# Challenge uniqueness and anti-repetition

## Problem

Changing "Create a logo for a coffee brand" into "Design a coffee company logo" is not a new challenge. IDs and titles alone are insufficient.

## Implemented levels

`detectDuplicate()` in `backend/src/domain/text.ts` checks, in order:

1. **Exact ID** comparison.
2. **Normalized title** comparison (Unicode NFKD, diacritics stripped, case-folded, punctuation removed, tokens sorted) — catches reordered/shallowly reworded titles.
3. **Normalized instruction** comparison — catches shared boilerplate briefs that differ only in title.
4. **Duplicate semantic fingerprint** — SHA-256 of category + concept key + submission type + normalized objective.
5. **Concept similarity** — same concept key with Jaccard ≥ 0.5 over semantic payload tokens (title + concept key).
6. **Near duplicate** — Jaccard ≥ 0.82 regardless of concept.
7. **Flagged-but-distinct** — same concept with lower similarity is reported as `same_concept_different_execution` but not rejected, allowing legitimately different executions.

Instruction boilerplate is deliberately excluded from similarity scoring: otherwise every variant from the same template would be falsely rejected. The concept key captures the unique subject; structured seeds use keys like `minimal-logo:coffee`.

## History policy

`user_challenge_history` records `shown` at the moment the server presents a challenge (not merely on completion), plus `opened`, `started`, `submitted`, `completed`, `skipped` and `expired`. A unique constraint prevents duplicate event rows. History is account-owned, so it survives logout, token refresh and reinstall after login, while different users keep independent histories. Archiving a challenge never deletes its history.

Discovery additionally excludes fingerprints/titles of all previously shown challenges in SQL, then applies the semantic safety net over the most recent 500 seen items. This balances strong novelty guarantees with bounded query cost for large catalogs.

## Publication pipeline

```
new candidate → quality validation → duplicate check → accept / reject / flag
             → source=generated candidates go to review, never straight to published
```

## Test evidence

Automated tests verify: a presented challenge is excluded from later discovery; history survives re-login; users have separate histories; archived challenges stay in history; near-duplicate, reordered-title and identical-instruction challenges are rejected; a genuinely different challenge is accepted; and generation results are held in review. See `docs/TESTING.md`.
