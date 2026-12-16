import { search } from '@orama/orama';
import { toPhoneticKey, toRoman } from '../phonetic/phonetic';
import type { WindowId } from '../types/ids';
import type { LectureIndex } from './lecture-index';
import type { PreparedQuery } from './query';
import { WEIGHTS } from './weights';

export type ScoredWindow = {
  windowId: WindowId;
  start: number;
  end: number;
  /** RRF of the keyword (+ meaning) rankings, normalised to [0, 1]: the result order. */
  rrf: number;
  /** Match strength in [0, 1] (BM25 ÷ lecture max, cosine above the lecture median): moments use it. */
  score: number;
  speechHit: boolean;
  screenHit: boolean;
  /** Query content words found in this window (by text or phonetic key). */
  wordsFound: string[];
};

/**
 * Reciprocal-rank fusion: Σ weight / (k + rank), divided by its maximum so that rank 1 in
 * every list scores 1.
 * @example fuseRanks([{ ids: ['a', 'b'], weight: 1 }], 60).get('a') // 1
 */
export function fuseRanks(
  lists: readonly { ids: readonly string[]; weight: number }[],
  k: number,
): Map<string, number> {
  const max = lists.reduce((s, l) => s + l.weight, 0) / (k + 1);
  const out = new Map<string, number>();
  for (const l of lists)
    l.ids.forEach((id, r) => out.set(id, (out.get(id) ?? 0) + l.weight / (k + r + 1) / max));
  return out;
}

const wordSet = (text: string) =>
  new Set(
    toRoman(text)
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean),
  );
/**
 * English plural → singular for romanised Latin words (joins → join, classes → class,
 * queries → query); -ss/-us/-is words and words of ≤ 3 letters stay as they are.
 */
export function singular(w: string): string {
  if (w.length <= 3 || !/^[a-z]+$/.test(w) || /(?:ss|us|is)$/.test(w)) return w;
  if (/(?:sh|ch|x|z|ss)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  return w.endsWith('s') ? w.slice(0, -1) : w;
}
const keySet = (text: string) => new Set(toPhoneticKey(text).split(' ').filter(Boolean));

/**
 * Content words of `q` found in `text`: same romanised word or phonetic key (plurals folded to
 * the singular on both sides), or a found expansion. The one matcher for ranking, moments,
 * highlights and missing words.
 */
export function wordsIn(q: PreparedQuery, text: string): string[] {
  if (!text) return [];
  const words = wordSet(text);
  const roman = ` ${[...words].join(' ')} `;
  for (const w of [...words]) words.add(singular(w));
  const keys = keySet([...words].join(' '));
  return q.contentWords.filter((w) => {
    const r = toRoman(w);
    return (
      words.has(r) ||
      words.has(singular(r)) ||
      keys.has(toPhoneticKey(w)) ||
      keys.has(toPhoneticKey(singular(r))) ||
      q.expansions.some((e) => roman.includes(` ${toRoman(e)} `))
    );
  });
}

// Orama's search is synchronous unless an async plugin is installed (none here).
const hitsOf = <R extends { hits: unknown[] }>(r: R | Promise<R>): R['hits'] => {
  if (r instanceof Promise) throw new Error('Orama search returned a Promise');
  return r.hits;
};

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2 : 0;
};

/**
 * Scores every window of the lecture (returned in time order). Without `vector` it is the
 * keyword + phonetic stage (instant); with one, the meaning ranking is fused in (RRF,
 * ARCHITECTURE §7.2 — not Orama's hybrid mode).
 * @example rankWindows(index, prepareQuery('inner join', { subject: 'sql' }), queryEmbedding)
 */
export function rankWindows(
  index: LectureIndex,
  q: PreparedQuery,
  vector?: ArrayLike<number>,
): ScoredWindow[] {
  const n = index.windows.length;
  if (!n) return [];
  const found = new Map(
    index.windows.map((w) => {
      const speech = wordsIn(q, w.speechText);
      const screen = wordsIn(q, w.screenText);
      return [
        w.id as string,
        {
          speech,
          screen,
          all: q.contentWords.filter((c) => speech.includes(c) || screen.includes(c)),
        },
      ];
    }),
  );

  // Content words only: with typo tolerance, stopwords ("by", "hai") would match everywhere.
  const words = q.contentWords.length ? q.contentWords : q.tokens;
  // Singular forms too, so "join" lines match "joins" exactly rather than only through tolerance.
  const roman = words.map(toRoman).flatMap((w) => [w, singular(w)]);
  const term = [
    ...new Set([...roman, ...q.expansions, ...[...roman, ...q.expansions].map(toPhoneticKey)]),
  ].join(' ');
  const kwRaw = new Map<string, number>();
  if (term.trim())
    for (const h of hitsOf(
      search(index.db, {
        term,
        properties: ['text', 'textPhonetic'],
        tolerance: WEIGHTS.tolerance,
        limit: n,
      }),
    )) {
      const screen = (found.get(h.id)?.screen.length ?? 0) > 0;
      kwRaw.set(
        h.id,
        h.score * (screen ? WEIGHTS.screenBoost * (q.isCode ? WEIGHTS.codeBoost : 1) : 1),
      );
    }
  const kwMax = Math.max(0, ...kwRaw.values());

  const cos = new Map<string, number>();
  if (vector)
    for (const h of hitsOf(
      search(index.db, {
        mode: 'vector',
        vector: { value: Array.from(vector), property: 'embedding' },
        similarity: 0,
        limit: n,
        includeVectors: false,
      }),
    ))
      cos.set(h.id, h.score);
  const cosMed = median(index.windows.map((w) => cos.get(w.id) ?? 0));
  const cosMax = Math.max(0, ...cos.values());

  const byScore = (m: Map<string, number>) => [...m.keys()].sort((a, b) => m.get(b)! - m.get(a)!);
  const rrf = fuseRanks(
    [
      { ids: byScore(kwRaw), weight: WEIGHTS.keyword },
      ...(vector ? [{ ids: byScore(cos), weight: WEIGHTS.vector }] : []),
    ],
    WEIGHTS.rrfK,
  );
  const wTotal = WEIGHTS.keyword + (vector ? WEIGHTS.vector : 0);

  return index.windows.map((w) => {
    const f = found.get(w.id)!;
    const kw = kwMax > 0 ? (kwRaw.get(w.id) ?? 0) / kwMax : 0;
    const c = cos.get(w.id);
    const vec =
      c !== undefined && cosMax > cosMed
        ? Math.min(1, Math.max(0, (c - cosMed) / (cosMax - cosMed)))
        : 0;
    const score = (WEIGHTS.keyword * kw + (vector ? WEIGHTS.vector * vec : 0)) / wTotal;
    return {
      windowId: w.id,
      start: w.start,
      end: w.end,
      rrf: rrf.get(w.id) ?? 0,
      score,
      // A meaning-only match (no word found) comes from the embedded text, which is speech.
      speechHit: f.speech.length > 0 || (f.all.length === 0 && score > 0),
      screenHit: f.screen.length > 0,
      wordsFound: f.all,
    };
  });
}
