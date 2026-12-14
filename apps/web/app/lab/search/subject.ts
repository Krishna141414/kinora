// Spike E: subject-word post-correction. Whisper prompting (prompt_ids) is declared but unused
// in Transformers.js 4.3.2, so known terms are fixed after transcription instead.
import { toPhoneticKey } from './phonetic';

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

/**
 * Replaces misheard terms (Spike E rule): a multi-word term matches an n-gram whose phonetic key
 * is within edit distance 1 ("group buy" → GROUP BY); a single-word term needs an exact key match
 * on a word used fewer than 3 times in the transcript (frequent words are the speaker's own).
 * Terms under 4 letters are never applied (too many false hits). `changes` allows undo.
 */
export function postCorrect(words: string[], terms: string[]) {
  const freq = new Map<string, number>();
  for (const w of words) freq.set(norm(w), (freq.get(norm(w)) ?? 0) + 1);
  const usable = terms
    .filter((t) => t.replace(/[^\p{L}]/gu, '').length >= 4)
    .map((t) => ({ t, n: t.split(/\s+/).length, key: toPhoneticKey(t) }))
    .sort((a, b) => b.n - a.n);
  const out: string[] = [];
  const changes: { i: number; from: string; to: string }[] = [];
  for (let i = 0; i < words.length;) {
    const hit = usable.find(({ t, n, key }) => {
      if (i + n > words.length) return false;
      const cand = words.slice(i, i + n).join(' ');
      if (norm(cand) === norm(t)) return false;
      const maxDist = n > 1 ? 1 : (freq.get(norm(cand)) ?? 0) >= 3 ? -1 : 0;
      return editDistance(toPhoneticKey(cand), key) <= maxDist;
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
