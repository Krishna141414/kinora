import { toPhoneticKey } from '../phonetic/phonetic';
import { singular } from '../search/rank';

function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(
        prev[j]! + 1,
        cur[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    prev = cur;
  }
  return prev[b.length]!;
}

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '');
const letters = (w: string) => w.replace(/[^\p{L}]/gu, '').length;

/**
 * Replaces misheard subject words (Spike E rule + Phase 2 tweak). A multi-word term matches an
 * n-gram whose phonetic key is within edit distance 1 ("group buy" → GROUP BY); a single-word
 * term needs an exact key match on a word used fewer than 3 times. Terms and heard words under
 * 4 letters are never touched ("few" ↛ fovea), nor is the term's plural ("cells" ↛ cell).
 * Every change is returned so it can be undone.
 * @example postCorrect(['group', 'buy'], ['GROUP BY']).words // ['GROUP BY']
 */
export function postCorrect(
  words: readonly string[],
  terms: readonly string[],
): { words: string[]; changes: { i: number; from: string; to: string }[] } {
  const freq = new Map<string, number>();
  for (const w of words) freq.set(norm(w), (freq.get(norm(w)) ?? 0) + 1);
  const usable = terms
    .filter((t) => letters(t) >= 4)
    .map((t) => ({ t, n: t.trim().split(/\s+/).length, key: toPhoneticKey(t) }))
    .sort((a, b) => b.n - a.n);
  const out: string[] = [];
  const changes: { i: number; from: string; to: string }[] = [];
  for (let i = 0; i < words.length;) {
    // One phonetic key per n-gram at this position, not one per term (was ~8 s per 2.5 h lecture).
    const keyAt = new Map<number, string>();
    const hit = usable.find(({ t, n, key }) => {
      if (i + n > words.length) return false;
      const cand = words.slice(i, i + n).join(' ');
      const heard = norm(cand);
      // A plural of the term is already right (DECISIONS 2026-12-16: "cells" ↛ "cell").
      if (heard === norm(t) || heard.split(' ').map(singular).join(' ') === norm(t)) return false;
      if (letters(cand) < 4) return false;
      const maxDist = n > 1 ? 1 : (freq.get(norm(cand)) ?? 0) >= 3 ? -1 : 0;
      if (!keyAt.has(n)) keyAt.set(n, toPhoneticKey(cand));
      const k = keyAt.get(n)!;
      return Math.abs(k.length - key.length) <= maxDist && editDistance(k, key) <= maxDist;
    });
    if (!hit) {
      out.push(words[i++]!);
      continue;
    }
    changes.push({ i: out.length, from: words.slice(i, i + hit.n).join(' '), to: hit.t });
    out.push(hit.t);
    i += hit.n;
  }
  return { words: out, changes };
}
