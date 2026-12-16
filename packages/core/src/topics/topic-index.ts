import { toPhoneticKey, toRoman } from '../phonetic/phonetic';
import type { LectureId, TopicId } from '../types/ids';
import type { Moment } from '../types/moment';
import type { Segment, Topic, TopicSegment, Window } from '../types/rows';
import { STOPWORDS } from '../vocab/stopwords';

/** Topic Index limits (ARCHITECTURE §5.9). */
export const TOPIC_INDEX = { maxTopics: 80, minPhraseOccurrences: 2, maxNgram: 3 } as const;

type Candidate = { label: string; source: Topic['source']; score: number; occurrences: number };
const PRIORITY: Record<Topic['source'], number> = { slide: 3, subject: 2, phrase: 1 };

const words = (text: string) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);
const isContent = (w: string) => !STOPWORDS.has(w) && !/^\d+$/.test(w) && w.length >= 2;
const count = (hay: string, needle: string) => hay.split(` ${needle} `).length - 1;

/**
 * Builds the Topic Index (ARCHITECTURE §5.9): slide titles (always kept), key phrases
 * (1–3 words, ≥ 2 occurrences, TF-IDF across topic segments × centrality) and subject words
 * present in the lecture; near-duplicates merged by phonetic key; ≤ 80 topics; each with its
 * moments from `findMoments`. Works without slide titles (caption lectures).
 * shortcut: phrases are merged by phonetic key only; the > 0.85 embedding merge needs phrase
 * embeddings from packages/ml (Phase 3).
 * @example buildTopicIndex({ lectureId, segments, windows, topicSegments, slideTitles: [], subjectTerms, findMoments })
 */
export function buildTopicIndex(o: {
  lectureId: LectureId;
  segments: readonly Segment[];
  windows: readonly Window[];
  topicSegments: readonly TopicSegment[];
  slideTitles: readonly { t: number; text: string }[];
  subjectTerms: readonly string[];
  findMoments: (label: string) => readonly Moment[];
}): Topic[] {
  const buckets = o.topicSegments.length ? o.topicSegments : [{ start: -Infinity, end: Infinity }];
  const bucketOf = (t: number) =>
    Math.max(
      0,
      buckets.findIndex((b) => t >= b.start && t < b.end),
    );
  const speech = o.segments.filter((s) => s.source === 'speech');

  // Phrase counts per topic segment.
  const tf = new Map<string, number[]>();
  for (const s of speech) {
    const ws = words(s.text);
    const b = bucketOf(s.start);
    for (let n = 1; n <= TOPIC_INDEX.maxNgram; n++)
      for (let i = 0; i + n <= ws.length; i++) {
        const g = ws.slice(i, i + n);
        if (!isContent(g[0]!) || !isContent(g.at(-1)!) || (n === 1 && g[0]!.length < 4)) continue;
        const key = g.join(' ');
        const row = tf.get(key) ?? Array<number>(buckets.length).fill(0);
        row[b]!++;
        tf.set(key, row);
      }
  }
  // Each window's words and its similarity to its topic's centroid don't depend on the phrase:
  // computed once (per phrase they took ~15 s on a 2 h 40 min lecture).
  const embedded = o.windows.flatMap((w) => {
    const seg = o.topicSegments.find((t) => w.start + 12.5 >= t.start && w.start + 12.5 < t.end);
    if (!w.embedding || !seg?.centroid.length) return [];
    return [
      {
        text: ` ${words(toRoman(w.text)).join(' ')} `,
        sim: w.embedding.reduce((s, x, i) => s + x * seg.centroid[i]!, 0),
      },
    ];
  });
  const centrality = (phrase: string) => {
    const roman = ` ${toRoman(phrase)} `;
    const sims = embedded.filter((w) => w.text.includes(roman)).map((w) => w.sim);
    return sims.length ? sims.reduce((a, b) => a + b, 0) / sims.length : 1;
  };
  const tfidf = (row: number[]) => {
    const df = row.filter((x) => x > 0).length;
    return row.reduce((s, x) => s + x, 0) * Math.log(1 + buckets.length / Math.max(1, df));
  };

  const candidates: Candidate[] = [];
  for (const [label, row] of tf) {
    const occurrences = row.reduce((a, b) => a + b, 0);
    if (occurrences >= TOPIC_INDEX.minPhraseOccurrences)
      candidates.push({
        label,
        source: 'phrase',
        occurrences,
        score: tfidf(row) * centrality(label),
      });
  }
  const allText = ` ${speech.map((s) => words(s.text).join(' ')).join(' ')} `;
  for (const term of o.subjectTerms) {
    const occurrences = count(allText, words(term).join(' '));
    if (occurrences)
      candidates.push({ label: term, source: 'subject', occurrences, score: occurrences });
  }
  for (const s of o.slideTitles) {
    const label = s.text.trim();
    if (label)
      candidates.push({ label, source: 'slide', occurrences: 1, score: Number.MAX_SAFE_INTEGER });
  }

  // Merge by phonetic key: higher source priority, then score, wins; occurrences add up.
  const merged = new Map<string, Candidate>();
  for (const c of candidates) {
    const key = toPhoneticKey(c.label);
    const prev = merged.get(key);
    if (!prev) merged.set(key, c);
    else {
      const win =
        PRIORITY[c.source] > PRIORITY[prev.source] ||
        (PRIORITY[c.source] === PRIORITY[prev.source] && c.score > prev.score)
          ? c
          : prev;
      merged.set(key, {
        ...win,
        occurrences: c.source === prev.source ? prev.occurrences + c.occurrences : win.occurrences,
      });
    }
  }
  // A phrase inside a longer kept one with at least as many occurrences adds nothing.
  const all = [...merged.values()];
  const padded = new Map(all.map((c) => [c, ` ${words(c.label).join(' ')} `]));
  const kept = all.filter(
    (c) =>
      c.source === 'slide' ||
      !all.some(
        (d) => d !== c && d.occurrences >= c.occurrences && padded.get(d)!.includes(padded.get(c)!),
      ),
  );
  kept.sort((a, b) => PRIORITY[b.source] - PRIORITY[a.source] || b.score - a.score);

  return kept.slice(0, TOPIC_INDEX.maxTopics).map((c, i) => ({
    id: `${o.lectureId}/topic/${i}` as TopicId,
    lectureId: o.lectureId,
    label: c.label,
    sortKey: toRoman(c.label),
    source: c.source,
    score: c.score,
    occurrences: c.occurrences,
    moments: o.findMoments(c.label).map((m) => ({ start: m.start, end: m.end, depth: m.depth })),
  }));
}
