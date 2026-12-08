# Challenge engine

## Responsibilities

- Store curated, generated and admin-created challenges with versioning and status (`draft`, `review`, `published`, `archived`).
- Validate content quality before publication.
- Generate controlled variations through a provider interface.
- Discover challenges that a specific user has never seen.
- Keep history, fingerprints, templates and subcategories extensible without app changes.

## Required structured metadata

Every challenge stores: id, category, subcategory, concept key, objective, scenario, instructions, constraints, difficulty, base points, submission type and spec, scoring rules, evaluation criteria, tags, semantic fingerprint, language, source, version, visibility window, expiry and audit fields.

Translations are linked by `translation_group` and are **not** counted as new challenges. A modified version uses `versionOf`, which archives the prior version and writes a `challenge_versions` snapshot. Archived challenges remain in history and analytics.

## Quality gates

`validateChallengeQuality` requires: title ≥ 6 chars, description ≥ 20, instructions ≥ 40, objective present, concept key present, difficulty 1–5, at least two evaluation criteria, and (for quizzes) verified question keys. Failures are rejected with a clear error; nothing is silently published.

## Generation

`GenerationProvider` is an interface:

```ts
interface GenerationProvider {
  id: string
  generate(input: { categoryId, subcategoryId?, difficulty?, excludeConcepts: string[] }): Promise<ChallengeInput[]>
}
```

`structured-v1` combines category-specific **angles** with concrete **subjects** (e.g. `constraint-remix` × `a staircase`), producing controlled, understandable and actionable challenges. Each candidate is validated, duplicate-checked, and placed in `review`. Nothing generated becomes public without owner approval. An optional AI provider can be added later behind the same interface; the core product never requires a paid API and no API keys exist in the Android app.

## Discovery and fallback

Discovery excludes challenges with a `shown` history event for the user, by exact fingerprint and normalized title, and applies a local semantic comparison against the 500 most recent shown challenges. If the requested category has no unseen content, the server searches other categories and reports `searchedOtherCategories`. If nothing is available, it returns an honest `NO_UNIQUE_CHALLENGE` notice instead of repeating content. The client displays that notice rather than filling the screen with fabricated items.

## Long-term scaling

Pagination uses keyset cursors `(created_at, id)`; indexes cover discovery, category, fingerprint, concept and expiry. Categories, templates and generation providers are data/config, not hardcoded UI lists. New challenge formats require a submission-type enum addition plus a server evaluator; the client treats unknown formats as manual-review submissions.
