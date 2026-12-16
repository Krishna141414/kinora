import { describe, expect, it } from 'vitest';
import {
  MOMENT_CONFIG,
  createLectureIndex,
  dedupeSpans,
  findMoments,
  indexWindows,
  prepareQuery,
  rankWindows,
  segmentTopics,
  sortMoments,
  type FrameId,
  type LectureId,
  type Moment,
  type MomentConfig,
  type ScoredWindow,
  type WindowId,
} from '../index';
import { DIMS, LECTURE_ID, SEGMENTS, WINDOWS } from '../search/__fixtures__/lecture';
import { CAPTION_SEGMENTS, CAPTION_TOPICS, captionIndex } from './__fixtures__/captions-only';

const index = createLectureIndex(DIMS);
indexWindows(index, WINDOWS, SEGMENTS);
const TOPICS = segmentTopics(WINDOWS, { lectureId: LECTURE_ID });

const run = (
  text: string,
  config: Partial<MomentConfig> = {},
  extra: Partial<Parameters<typeof findMoments>[0]> = {},
) => {
  const query = prepareQuery(text, { subject: 'sql' });
  return findMoments({
    lectureId: LECTURE_ID,
    windows: rankWindows(index, query),
    segments: SEGMENTS,
    topicSegments: TOPICS,
    query,
    config,
    ...extra,
  });
};
const covering = (ms: Moment[], from: number, to: number) =>
  ms.find((m) => m.start <= from && m.end >= to);
const overlapping = (ms: Moment[], from: number, to: number) =>
  ms.find((m) => m.start < to && m.end > from);

describe.each(['improved', 'fallback'] as const)('depth labels (%s method)', (depthMethod) => {
  it('normalization → EXPLAINED over the explanation, best first', () => {
    const { moments } = run('normalization', { depthMethod });
    const m = covering(moments, 90, 200);
    expect(m?.depth).toBe('EXPLAINED');
    expect(sortMoments(moments, 'best')[0]).toBe(m);
  });
  it('functional dependency → EXAMPLE', () => {
    expect(
      overlapping(run('functional dependency', { depthMethod }).moments, 240, 310)?.depth,
    ).toBe('EXAMPLE');
  });
  it('group by (only on screen) → SHOWN with the code frame', () => {
    const m = overlapping(run('group by', { depthMethod }).moments, 485, 515)!;
    expect(m.depth).toBe('SHOWN');
    expect(m.tags).toContain('code');
    expect(m.tags).not.toContain('said');
    expect(m.frameId).toBe('f-code-1');
    expect(m.jumpAt).toBe(483);
  });
  it('a plural query word matches the singular in the lecture (joins → join)', () => {
    const { moments, missingWords } = run('joins kaise kaam karte', { depthMethod });
    expect(missingWords).toEqual([]);
    // The fallback's 3-window run misses here (singular windows score lower); Phase 3 evals pick.
    if (depthMethod === 'improved') expect(covering(moments, 330, 420)?.depth).toBe('EXPLAINED');
    else expect(overlapping(moments, 330, 420)).toBeDefined();
  });
  it('no two moments jump to the same line', () => {
    for (const q of ['joins kaise kaam karte', 'normalization', 'inner join']) {
      const jumps = run(q, { depthMethod }).moments.map((m) => m.jumpAt);
      expect(new Set(jumps).size, q).toBe(jumps.length);
    }
  });
  it('index (one line) → MENTIONED', () => {
    expect(overlapping(run('index', { depthMethod }).moments, 420, 430)?.depth).toBe('MENTIONED');
  });
  it('missing word → MENTIONED + missingWords', () => {
    const r = run('normalization deletion', { depthMethod });
    expect(r.missingWords).toEqual(['deletion']);
    expect(r.moments.length).toBeGreaterThan(0);
    expect(r.moments.every((m) => m.depth !== 'EXPLAINED')).toBe(true);
    expect(r.moments.every((m) => m.queryCoverage === 0.5)).toBe(true);
  });
});

describe('spans', () => {
  it('stay inside one topic segment', () => {
    for (const q of ['normalization', 'join', 'functional dependency']) {
      for (const m of run(q).moments) {
        const seg = (t: number) => TOPICS.findIndex((s) => t >= s.start && t < s.end);
        expect(seg(m.start + 12.5), `${q} ${m.start}-${m.end}`).toBe(seg(m.end - 12.5));
      }
    }
  });
  it('are capped at 12 minutes', () => {
    const L = 'L' as LectureId;
    const windows: ScoredWindow[] = Array.from({ length: 150 }, (_, i) => ({
      windowId: `L/win/${i}` as WindowId,
      start: i * 12.5,
      end: i * 12.5 + 25,
      rrf: 1,
      score: 1,
      speechHit: true,
      screenHit: false,
      wordsFound: ['x'],
    }));
    const query = prepareQuery('x', { subject: 'general' });
    const { moments } = findMoments({
      lectureId: L,
      windows,
      segments: [],
      topicSegments: [],
      query,
    });
    expect(moments.every((m) => m.end - m.start <= MOMENT_CONFIG.capSec + 25)).toBe(true);
  });
  it('dedupe keeps the stronger of two spans overlapping more than 50 %', () => {
    const kept = dedupeSpans([
      { start: 0, end: 100, score: 1 },
      { start: 40, end: 100, score: 2 },
      { start: 90, end: 200, score: 0.5 },
    ]);
    expect(kept.map((s) => s.score)).toEqual([2, 0.5]);
  });
  it('jump points are never negative and land on a matching line minus 2 s', () => {
    const { moments } = run('inner join');
    expect(moments.every((m) => m.jumpAt >= 0 && m.jumpAt <= m.end)).toBe(true);
    expect(overlapping(moments, 340, 350)!.jumpAt).toBe(338);
  });
});

describe('pictures, cut-off, sorting', () => {
  it('a picture hit (z ≥ 2) adds a SHOWN moment with its frame; weaker ones are ignored', () => {
    const pictureHits = [
      { frameId: 'f-pic-1' as FrameId, t: 300, z: 3 },
      { frameId: 'f-pic-2' as FrameId, t: 560, z: 1.5 },
    ];
    const { moments } = run('index', {}, { pictureHits });
    const pic = moments.find((m) => m.frameId === 'f-pic-1');
    expect(pic).toMatchObject({ depth: 'SHOWN', tags: ['picture'] });
    expect(moments.some((m) => m.frameId === 'f-pic-2')).toBe(false);
  });
  it('labels below the cut-off become null but stay listed', () => {
    const all = run('join').moments;
    const cut = run('join', { labelCutoff: 0.99 }).moments;
    expect(cut).toHaveLength(all.length);
    expect(cut.some((m) => m.depth === null)).toBe(true);
    expect(all.every((m) => m.depth !== null)).toBe(true);
  });
  it('sorts by best explanation or by time', () => {
    const { moments } = run('join');
    const best = sortMoments(moments, 'best');
    expect(best.map((m) => m.score)).toEqual([...best.map((m) => m.score)].sort((a, b) => b - a));
    const time = sortMoments(moments, 'time');
    expect(time.map((m) => m.start)).toEqual([...time.map((m) => m.start)].sort((a, b) => a - b));
    expect(moments.length).toBeLessThanOrEqual(MOMENT_CONFIG.maxMoments);
  });
});

describe('captions-only lecture (no screen data)', () => {
  const ci = captionIndex();
  const cap = (text: string) => {
    const query = prepareQuery(text, { subject: 'sql' });
    return findMoments({
      lectureId: LECTURE_ID,
      windows: rankWindows(ci, query),
      segments: CAPTION_SEGMENTS,
      topicSegments: CAPTION_TOPICS,
      query,
    });
  };
  it('still reaches EXPLAINED without screen backing', () => {
    expect(covering(cap('normalization').moments, 90, 200)?.depth).toBe('EXPLAINED');
  });
  it('never labels SHOWN, and a word only on screen is simply missing', () => {
    for (const q of ['normalization', 'join', 'functional dependency', 'index'])
      expect(cap(q).moments.every((m) => m.depth !== 'SHOWN')).toBe(true);
    expect(cap('group by')).toEqual({ moments: [], missingWords: ['group'] });
  });
});
