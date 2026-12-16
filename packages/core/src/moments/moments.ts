import { toPhoneticKey, toRoman } from '../phonetic/phonetic';
import type { PreparedQuery } from '../search/query';
import type { ScoredWindow } from '../search/rank';
import { WEIGHTS } from '../search/weights';
import type { FrameId, LectureId, MomentId } from '../types/ids';
import type { Moment } from '../types/moment';
import type { Segment, Tag, TopicSegment } from '../types/rows';
import { CUES } from '../vocab/load';
import { MOMENT_CONFIG, type MomentConfig } from './config';
import { labelDepth, type SpanFeatures } from './depth';
import { dedupeSpans } from './spans';

/** A CLIP picture match from the vision worker (Phase 3): frame, time, z-scored similarity. */
export type PictureHit = { frameId: FrameId; t: number; z: number };

type W = ScoredWindow & { picture?: FrameId };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cueRe = (cues: string[]) =>
  new RegExp(`(?:^|[^\\p{L}])(?:${cues.map(escapeRe).join('|')})(?=$|[^\\p{L}])`, 'giu');
const TEACH = cueRe(CUES.teach);
const EXAMPLE = cueRe(CUES.example);

/** Query content words found in `text` (romanised word or phonetic key), lowercase. */
function foundIn(q: PreparedQuery, text: string): string[] {
  const roman = new Set(toRoman(text).split(/[^\p{L}\p{N}]+/u));
  const keys = new Set(toPhoneticKey(text).split(' '));
  return q.contentWords.filter((w) => roman.has(toRoman(w)) || keys.has(toPhoneticKey(w)));
}

/** Character ranges of found query words in `text` (for highlighting; text is never HTML). */
function highlights(q: PreparedQuery, text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const m of text.matchAll(/[\p{L}\p{M}\p{N}]+/gu))
    if (foundIn(q, m[0]).length) out.push([m.index, m.index + m[0].length]);
  return out;
}

/**
 * Windows → All Moments (ARCHITECTURE §7.3–7.5): hits → merge (≤ 20 s, never across a topic
 * change) → extend inside the topic segment → cap → features → depth label → dedupe → top 20.
 * `missingWords` = query words found nowhere in the lecture (Spike D's "deletion").
 * @example findMoments({ lectureId, windows: rankWindows(index, q), segments, topicSegments, query: q })
 */
export function findMoments(o: {
  lectureId: LectureId;
  windows: readonly ScoredWindow[];
  segments: readonly Segment[];
  topicSegments: readonly TopicSegment[];
  query: PreparedQuery;
  pictureHits?: readonly PictureHit[];
  config?: Partial<MomentConfig>;
}): { moments: Moment[]; missingWords: string[] } {
  const c = { ...MOMENT_CONFIG, ...o.config };
  const q = o.query;
  const everFound = new Set(o.windows.flatMap((w) => w.wordsFound));
  const missingWords = q.contentWords.filter((w) => !everFound.has(w));

  const pics: W[] = (o.pictureHits ?? [])
    .filter((p) => p.z >= WEIGHTS.pictureZ)
    .map((p) => ({
      windowId: `${p.frameId}` as ScoredWindow['windowId'],
      start: Math.max(0, p.t - c.pictureHalfSec),
      end: p.t + c.pictureHalfSec,
      rrf: 0,
      score: Math.min(1, 0.6 + 0.1 * (p.z - WEIGHTS.pictureZ)),
      speechHit: false,
      screenHit: true,
      wordsFound: [],
      picture: p.frameId,
    }));
  const ws: W[] = [...o.windows, ...pics].sort((a, b) => a.start - b.start || a.end - b.end);
  if (!ws.length) return { moments: [], missingWords };

  const best = Math.max(...ws.map((w) => w.score));
  if (best <= 0) return { moments: [], missingWords };
  const thr = Math.max(c.floor, c.rel * best);
  const ext = Math.max(c.floor, c.extendRel * best);
  const isHit = (w: W) => w.score >= thr;
  const scores = o.windows.map((w) => w.score);
  const mu = scores.reduce((a, b) => a + b, 0) / Math.max(1, scores.length);
  const sd =
    Math.sqrt(scores.reduce((a, b) => a + (b - mu) ** 2, 0) / Math.max(1, scores.length)) || 1;
  const topicOf = (w: W) => {
    const mid = (w.start + w.end) / 2;
    return o.topicSegments.findIndex((s) => mid >= s.start && mid < s.end);
  };

  // 1–2. Hits merged when ≤ gapSec apart and in the same topic segment → index ranges.
  const ranges: [number, number][] = [];
  ws.forEach((w, i) => {
    if (!isHit(w)) return;
    const last = ranges.at(-1);
    if (last && w.start - ws[last[1]]!.end <= c.gapSec && topicOf(w) === topicOf(ws[last[1]]!))
      last[1] = i;
    else ranges.push([i, i]);
  });

  const spans = ranges.map(([a0, b0]) => {
    let [a, b] = [a0, b0];
    // 3. Extend while neighbours stay similar, inside the topic segment, up to the cap.
    const topic = topicOf(ws[a]!);
    const dur = () => ws[b]!.end - ws[a]!.start;
    while (a > 0 && ws[a - 1]!.score >= ext && topicOf(ws[a - 1]!) === topic && dur() < c.capSec)
      a--;
    while (
      b < ws.length - 1 &&
      ws[b + 1]!.score >= ext &&
      topicOf(ws[b + 1]!) === topic &&
      dur() < c.capSec
    )
      b++;
    let span = ws.slice(a, b + 1);
    while (span.length > 1 && span.at(-1)!.end - span[0]!.start > c.capSec)
      span = span.slice(0, -1);
    const start = span[0]!.start;
    const end = Math.max(...span.map((w) => w.end));

    const inSpan = o.segments.filter((s) => s.start < end && s.end > start);
    const speech = inSpan.filter((s) => s.source === 'speech');
    const screen = inSpan.filter((s) => s.source === 'screen' && foundIn(q, s.text).length);
    const speechText = toRoman(speech.map((s) => s.text).join(' '));
    const words = new Set(span.flatMap((w) => w.wordsFound));
    let run = 0;
    let longestRun = 0;
    for (const w of span) longestRun = Math.max(longestRun, (run = isHit(w) ? run + 1 : 0));
    const hits = span.filter(isHit);
    const duration = end - start;
    const matching = speech.filter((s) => foundIn(q, s.text).length);
    const f: SpanFeatures = {
      evidenceSec: matching.length
        ? Math.max(...matching.map((s) => s.end)) - Math.min(...matching.map((s) => s.start))
        : duration,
      hitShare: hits.length / span.length,
      peak: Math.max(...span.map((w) => w.score)),
      meanZ: span.reduce((s, w) => s + (w.score - mu) / sd, 0) / span.length,
      longestRun,
      queryCoverage: q.contentWords.length ? words.size / q.contentWords.length : 1,
      teachPerMin: (speechText.match(TEACH)?.length ?? 0) / (duration / 60),
      exampleCues: speechText.match(EXAMPLE)?.length ?? 0,
      hasCodeFrame: screen.some((s) => s.tag === 'code'),
      screenBacking: hits.some((w) => w.screenHit),
      speechMatch: hits.some((w) => w.speechHit),
    };
    const { depth, confidence } = labelDepth(f, c);

    // 4. Jump to the best-matching line: most query words, earliest; screen line for SHOWN.
    const lines = f.speechMatch ? speech : screen;
    const bestLine = [...lines].sort(
      (x, y) => foundIn(q, y.text).length - foundIn(q, x.text).length || x.start - y.start,
    )[0];
    const peakW = span.reduce((p, w) => (w.score > p.score ? w : p));
    const anchor = bestLine && foundIn(q, bestLine.text).length ? bestLine.start : peakW.start;
    const picture = span.find((w) => w.picture)?.picture;

    const tags: Tag[] = [];
    if (f.speechMatch) tags.push('said');
    if (screen.some((s) => s.tag === 'code')) tags.push('code');
    if (screen.some((s) => s.tag === 'slide')) tags.push('slide');
    if (picture) tags.push('picture');

    const w = c.sortWeights;
    const score =
      w.peak * f.peak +
      w.duration * Math.log1p(duration / 60) +
      w.hitShare * f.hitShare +
      w.coverage * f.queryCoverage +
      w.teach * Math.min(f.teachPerMin, 3) +
      w.screen * (f.screenBacking ? 1 : 0) +
      c.depthBonus[depth];
    const previewText = (bestLine?.text ?? '').slice(0, 200);
    const frameId = picture ?? (depth === 'SHOWN' ? screen[0]?.frameId : undefined);
    return {
      start,
      end,
      score,
      moment: {
        start,
        end,
        jumpAt: Math.max(0, anchor - c.jumpLeadSec),
        depth: confidence >= c.labelCutoff ? depth : null,
        confidence,
        tags,
        score,
        queryCoverage: f.queryCoverage,
        preview: { text: previewText, highlights: highlights(q, previewText) },
        ...(frameId && { frameId }),
      },
    };
  });

  // 5. Dedupe, best first, top N.
  const moments = dedupeSpans(spans, c.dedupeOverlap)
    .slice(0, c.maxMoments)
    .map((s, i) => ({ id: `${o.lectureId}/m/${i}` as MomentId, ...s.moment }));
  return { moments, missingWords };
}
