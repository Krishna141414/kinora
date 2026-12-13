// Spike B: 30 s chunks overlap by the stride, so the words at a seam can come out twice.

export type Word = { text: string; start: number; end: number };

const norm = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}']/gu, '');

/**
 * Returns `next` without its leading words that repeat the tail of `prev`. Only applies when the
 * chunks really overlap in time, so a speaker genuinely repeating a phrase later is kept.
 */
export function dedupeSeam(prev: Word[], next: Word[]): Word[] {
  const prevEnd = prev.at(-1)?.end ?? -Infinity;
  if (!next.length || next[0]!.start >= prevEnd) return next;
  for (let k = Math.min(prev.length, next.length); k > 0; k--) {
    const tail = prev.slice(-k).map((w) => norm(w.text));
    if (next.slice(0, k).every((w, i) => norm(w.text) === tail[i])) return next.slice(k);
  }
  return next;
}
