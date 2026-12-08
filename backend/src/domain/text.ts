import crypto from 'node:crypto';

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'with', 'by', 'from', 'is', 'are',
  'be', 'your', 'you', 'it', 'its', 'as', 'at', 'that', 'this', 'create', 'make', 'design', 'write',
  'find', 'build', 'give', 'show', 'using', 'use', 'into', 'about', 'one', 'two', 'new', 'how',
]);

export function normalizeText(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeTitle(input: string): string {
  return normalizeText(input).split(' ').sort().join(' ');
}

export function tokenize(input: string): string[] {
  const tokens = normalizeText(input).split(' ').filter((t) => t.length > 2 && !STOP_WORDS.has(t));
  return [...new Set(tokens.map((t) => t.replace(/(ing|ed|es|s)$/, '')))].sort();
}

export function jaccard(a: string[], b: string[]): number {
  if (!a.length && !b.length) return 1;
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const t of setA) if (setB.has(t)) intersection++;
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : intersection / union;
}

export interface DuplicateCheck {
  duplicate: boolean;
  reason: string;
  similarity: number;
}

export interface ComparableChallenge {
  id?: string;
  title: string;
  instructions: string;
  objective: string;
  conceptKey: string;
  semanticFingerprint?: string;
  categoryId?: string;
  subcategoryId?: string | null;
  submissionType?: string;
  tokens?: string[];
}

export function semanticFingerprint(c: Pick<ComparableChallenge, 'conceptKey' | 'objective' | 'submissionType' | 'categoryId'>): string {
  const basis = [c.categoryId ?? '', c.conceptKey, c.submissionType ?? '', normalizeText(c.objective)].join('|');
  return crypto.createHash('sha256').update(basis).digest('hex');
}

/** Multi-level repetition detection. Returns the strongest reason found. */
export function detectDuplicate(candidate: ComparableChallenge, existing: ComparableChallenge[]): DuplicateCheck {
  let best: DuplicateCheck = { duplicate: false, reason: 'unique', similarity: 0 };
  const candTitle = normalizeTitle(candidate.title);
  const candInstructions = normalizeText(candidate.instructions);
  // Compare the semantic payload (subject + concept), not shared instruction boilerplate.
  const candTokens = candidate.tokens ?? tokenize(`${candidate.title} ${candidate.conceptKey}`);
  const candFp = candidate.semanticFingerprint ?? semanticFingerprint(candidate);

  for (const other of existing) {
    if (candidate.id && other.id === candidate.id) {
      return { duplicate: true, reason: 'exact_id', similarity: 1 };
    }
    if (normalizeTitle(other.title) === candTitle && candTitle.length > 0) {
      return { duplicate: true, reason: 'normalized_title', similarity: 1 };
    }
    if (normalizeText(other.instructions) === candInstructions && candInstructions.length > 0) {
      return { duplicate: true, reason: 'normalized_instructions', similarity: 1 };
    }
    if (other.semanticFingerprint === candFp) {
      return { duplicate: true, reason: 'duplicate_fingerprint', similarity: 1 };
    }
    const otherTokens = other.tokens ?? tokenize(`${other.title} ${other.conceptKey}`);
    const similarity = jaccard(candTokens, otherTokens);
    const sameConcept = other.conceptKey === candidate.conceptKey;
    if (sameConcept && similarity >= 0.5) {
      if (similarity > best.similarity) best = { duplicate: true, reason: 'concept_similarity', similarity };
    } else if (similarity >= 0.82) {
      if (similarity > best.similarity) best = { duplicate: true, reason: 'near_duplicate', similarity };
    } else if (sameConcept && similarity > best.similarity) {
      best = { duplicate: false, reason: 'same_concept_different_execution', similarity };
    }
  }
  return best;
}

export function slugify(input: string): string {
  return normalizeText(input).replace(/\s+/g, '-').slice(0, 60);
}
