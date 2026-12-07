/**
 * Lightweight client-safe string similarity for the Import Data review
 * step (fuzzy-matching a CSV row's description against existing budget
 * line items). Dice coefficient over character bigrams, no dependency,
 * runs identically in the browser (client component) and on the server
 * (Server Action re-validation).
 */

function normalize(s: string): string {
  return s.toLowerCase().trim().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ");
}

function bigrams(s: string): Set<string> {
  const n = normalize(s);
  const grams = new Set<string>();
  for (let i = 0; i < n.length - 1; i++) grams.add(n.slice(i, i + 2));
  return grams;
}

/** 0 (no overlap) to 1 (identical after normalization). */
export function similarity(a: string, b: string): number {
  const A = bigrams(a);
  const B = bigrams(b);
  if (A.size === 0 || B.size === 0) return normalize(a) === normalize(b) ? 1 : 0;
  let intersection = 0;
  for (const g of A) if (B.has(g)) intersection++;
  return (2 * intersection) / (A.size + B.size);
}

export function bestMatch<T>(
  query: string,
  candidates: T[],
  getText: (item: T) => string,
): { item: T; score: number } | null {
  let best: { item: T; score: number } | null = null;
  for (const item of candidates) {
    const score = similarity(query, getText(item));
    if (!best || score > best.score) best = { item, score };
  }
  return best;
}

/** Below this, the import review UI defaults a row to "+ Create new line item" instead of guessing. */
export const FUZZY_MATCH_THRESHOLD = 0.35;
