// Word error rate for Spike A/B quality numbers (Phase 17 uses jiwer for the published ones).

/** Lowercase words; punctuation dropped, letters/marks/digits (any script) and inner apostrophes kept. */
export function normalizeForWer(text: string): string[] {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}'\s]+/gu, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter(Boolean);
}

/** (substitutions + deletions + insertions) / reference words, by word-level edit distance. */
export function wordErrorRate(ref: string, hyp: string): number {
  const r = normalizeForWer(ref);
  const h = normalizeForWer(hyp);
  if (!r.length) return h.length ? 1 : 0;
  let prev = Array.from({ length: h.length + 1 }, (_, j) => j);
  for (let i = 1; i <= r.length; i++) {
    const cur = [i];
    for (let j = 1; j <= h.length; j++)
      cur[j] = Math.min(
        prev[j]! + 1,
        cur[j - 1]! + 1,
        prev[j - 1]! + (r[i - 1] === h[j - 1] ? 0 : 1),
      );
    prev = cur;
  }
  return prev[h.length]! / r.length;
}
