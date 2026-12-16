/**
 * Every search weight in one place (ARCHITECTURE §7.2). Tuned on the eval set (Phase 3/15),
 * final values logged in DECISIONS.
 */
export const WEIGHTS = {
  /** Reciprocal-rank fusion constant (Spike D, DECISIONS 2026-12-14). */
  rrfK: 60,
  keyword: 1,
  vector: 1,
  /** Orama typo tolerance for the BM25 terms. */
  tolerance: 1,
  /** A window whose screen text (OCR: slide/code) has query words. */
  screenBoost: 1.2,
  /** Extra boost for screen matches when the query looks like code. */
  codeBoost: 1.5,
  /** Picture hits: CLIP z-score at or above this adds a picture hit (ARCHITECTURE §7.2). */
  pictureZ: 2,
} as const;
