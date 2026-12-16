import type { Cue } from '../parse/time';
import { toPhoneticKey } from '../phonetic/phonetic';
import type { LectureId, SegmentId } from '../types/ids';
import type { Segment } from '../types/rows';
import { detectLang } from './lang';

/** Longest speech segment (ARCHITECTURE §5.7 input; BUILD_PROMPT Phase 2 step 4). */
export const MAX_SEGMENT_SEC = 15;
/** Auto captions have no punctuation, so a silence this long ends a segment instead. */
export const PAUSE_SEC = 1;

const SENTENCE_END = /[.?!।॥]["')\]]?$/;
const SENTENCES = /[^.?!।॥]+(?:[.?!।॥]+["')\]]?|$)/g;

/**
 * True when ≥ 10 % of cues end a sentence: manual captions and ASR do, auto captions don't.
 * @example isPunctuated([{ start: 0, end: 1, text: 'Hi.' }]) // true
 */
export function isPunctuated(cues: readonly Cue[]): boolean {
  return (
    cues.length > 0 && cues.filter((c) => SENTENCE_END.test(c.text)).length / cues.length >= 0.1
  );
}

/** Splits `text` at character offsets, giving each part its share of [start, end]. */
function splitByChars(c: Cue, parts: string[]): Cue[] {
  const total = parts.reduce((n, p) => n + p.length, 0) || 1;
  const out: Cue[] = [];
  let at = 0;
  for (const p of parts) {
    const start = c.start + ((c.end - c.start) * at) / total;
    at += p.length;
    out.push({ start, end: c.start + ((c.end - c.start) * at) / total, text: p.trim() });
  }
  out.at(-1)!.end = c.end;
  return out.filter((x) => x.text);
}

/** Words of one cue in `n` groups of about equal characters. */
function wordChunks(text: string, n: number): string[] {
  const words = text.split(' ');
  const target = text.length / n;
  const chunks: string[] = [];
  let cur: string[] = [];
  let len = 0;
  for (const w of words) {
    if (cur.length && len + w.length / 2 > target * (chunks.length + 1)) {
      chunks.push(cur.join(' ') + ' ');
      cur = [];
    }
    cur.push(w);
    len += w.length + 1;
  }
  chunks.push(cur.join(' '));
  return chunks;
}

/** A cue longer than the cap → pieces ≤ the cap: sentence ends first, then words. */
function splitLong(c: Cue): Cue[] {
  if (c.end - c.start <= MAX_SEGMENT_SEC) return [c];
  return splitByChars(c, c.text.match(SENTENCES) ?? [c.text]).flatMap((s) => {
    const n = Math.ceil((s.end - s.start) / MAX_SEGMENT_SEC);
    return n > 1 ? splitByChars(s, wordChunks(s.text, n)) : [s];
  });
}

/**
 * Caption cues or ASR chunks → speech segments of ≤ 15 s. Punctuated text closes at sentence
 * ends; auto captions (no punctuation) close at pauses ≥ 1 s. Ids are `<lectureId>/seg/<n>`.
 * @example cuesToSegments(cues, { lectureId, startIndex: segmentsSoFar })
 */
export function cuesToSegments(
  cues: readonly Cue[],
  o: { lectureId: LectureId; startIndex?: number },
): Segment[] {
  const punctuated = isPunctuated(cues);
  const groups: Cue[][] = [];
  let cur: Cue[] = [];
  const close = () => cur.length && (groups.push(cur), (cur = []));
  for (const c of cues.flatMap(splitLong)) {
    const prev = cur.at(-1);
    if (
      prev &&
      (c.end - cur[0]!.start > MAX_SEGMENT_SEC || (!punctuated && c.start - prev.end >= PAUSE_SEC))
    )
      close();
    cur.push(c);
    if (punctuated && SENTENCE_END.test(c.text)) close();
  }
  close();
  return groups.map((g, i) => {
    const text = g.map((c) => c.text).join(' ');
    return {
      id: `${o.lectureId}/seg/${(o.startIndex ?? 0) + i}` as SegmentId,
      lectureId: o.lectureId,
      source: 'speech',
      tag: 'said',
      start: g[0]!.start,
      end: g.at(-1)!.end,
      text,
      textPhonetic: toPhoneticKey(text),
      lang: detectLang(text),
    };
  });
}
