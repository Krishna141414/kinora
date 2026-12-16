/**
 * Drops a span that overlaps a stronger kept one by more than `overlap` of the shorter span.
 * Returns the kept spans strongest first.
 * @example dedupeSpans([{ start: 0, end: 10, score: 1 }, { start: 2, end: 10, score: 2 }]) // keeps the 2nd
 */
export function dedupeSpans<T extends { start: number; end: number; score: number }>(
  spans: readonly T[],
  overlap = 0.5,
): T[] {
  const kept: T[] = [];
  for (const s of [...spans].sort((a, b) => b.score - a.score)) {
    const clash = kept.some(
      (k) =>
        Math.min(k.end, s.end) - Math.max(k.start, s.start) >
        overlap * Math.min(k.end - k.start, s.end - s.start),
    );
    if (!clash) kept.push(s);
  }
  return kept;
}
