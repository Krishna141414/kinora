import { describe, expect, it } from 'vitest';
import {
  WEIGHTS,
  createLectureIndex,
  fuseRanks,
  indexWindows,
  prepareQuery,
  rankWindows,
  singular,
  type LectureId,
  type Segment,
  type SegmentId,
  type Window,
  type WindowId,
} from '../index';
import { DIMS, SEGMENTS, WINDOWS, topicVector } from './__fixtures__/lecture';

const q = (text: string, subject: Parameters<typeof prepareQuery>[1]['subject'] = 'sql') =>
  prepareQuery(text, { subject });
const fixtureIndex = () => {
  const index = createLectureIndex(DIMS);
  indexWindows(index, WINDOWS, SEGMENTS);
  return index;
};
const top = (ws: ReturnType<typeof rankWindows>) => [...ws].sort((a, b) => b.rrf - a.rrf)[0]!;

describe('prepareQuery', () => {
  it('normalises case, punctuation and Unicode; drops stopwords from content words', () => {
    const p = q('  Inner-JOIN, kya hai? ');
    expect(p.normalized).toBe('inner join kya hai');
    expect(p.tokens).toEqual(['inner', 'join', 'kya', 'hai']);
    expect(p.contentWords).toEqual(['inner', 'join']);
    expect(p.phonetic).toBe('anar jan ky h');
  });
  it('Hinglish question phrasing is not a content word ("kaise kaam karta hai")', () => {
    expect(q('joins kaise kaam karte hain').contentWords).toEqual(['joins']);
    expect(q('kaam').contentWords).toEqual([]);
  });
  it('expands an abbreviation (ACL → anterior cruciate ligament) and back', () => {
    expect(q('ACL tear', 'medical-physio').expansions).toContain('anterior cruciate ligament');
    expect(q('anterior cruciate ligament', 'medical-physio').expansions).toContain('acl');
  });
  it('uses the user’s custom terms for expansion too', () => {
    expect(prepareQuery('KNN', { subject: 'general', customTerms: [] }).expansions).toEqual([]);
    expect(q('CTE kya hota hai').expansions).toContain('common table expression');
  });
  it.each([
    ['select dept group by', true],
    ['x => y', true],
    ['kaunsa code likha tha', true],
    ['wo function jo likha tha', true],
    ['normalization kya hai', false],
  ])('detects code in %s → %s', (text, isCode) => expect(q(text).isCode).toBe(isCode));
});

describe('fuseRanks (RRF)', () => {
  it('sums weight / (k + rank) over the lists, normalised so rank 1 in every list = 1', () => {
    const k = 60;
    const s = fuseRanks(
      [
        { ids: ['b', 'c'], weight: 1 },
        { ids: ['c', 'a', 'd', 'b'], weight: 1 },
      ],
      k,
    );
    const max = 2 / (k + 1);
    expect(s.get('c')).toBeCloseTo((1 / (k + 2) + 1 / (k + 1)) / max, 12);
    expect(s.get('b')).toBeCloseTo((1 / (k + 1) + 1 / (k + 4)) / max, 12);
    expect(s.get('a')).toBeCloseTo(1 / (k + 2) / max, 12);
    expect(s.has('e')).toBe(false);
  });
});

describe('rankWindows', () => {
  it('returns every window in time order, keyword-first when there is no vector', () => {
    const ws = rankWindows(fixtureIndex(), q('normalization'));
    expect(ws).toHaveLength(WINDOWS.length);
    expect(ws.map((w) => w.start)).toEqual([...ws.map((w) => w.start)].sort((a, b) => a - b));
    // BM25 saturates: the one-line recap at 550 s may rank first; the explaining span is
    // picked by moments (span features), not by one window's rank.
    const best5 = [...ws].sort((a, b) => b.rrf - a.rrf).slice(0, 5);
    expect(best5.every((w) => w.wordsFound.includes('normalization'))).toBe(true);
    expect(best5.filter((w) => w.start >= 50 && w.end <= 240).length).toBeGreaterThanOrEqual(3);
    expect(
      ws.filter((w) => w.wordsFound.length === 0).every((w) => w.score === 0 && w.rrf === 0),
    ).toBe(true);
  });
  it('finds Roman text from a Devanagari query and Devanagari text from a Roman one', () => {
    const index = fixtureIndex();
    // The Devanagari query matches through the phonetic field only, so the order can differ;
    // the matching windows must not.
    const hitIds = (text: string) =>
      rankWindows(index, q(text))
        .filter((w) => w.score > 0)
        .map((w) => w.windowId);
    expect(hitIds('नॉर्मलाइज़ेशन')).toEqual(hitIds('normalization'));
    const hit = top(rankWindows(index, q('consistency')));
    expect(hit.start).toBeLessThan(170); // the Devanagari line is at 160–170 s
    expect(hit.end).toBeGreaterThan(160);
  });
  it('fuses the meaning ranking when a query vector is given', () => {
    const index = fixtureIndex();
    const ws = rankWindows(index, q('zxqv plmk'), topicVector(3));
    const best = top(ws);
    expect(best.start).toBeGreaterThanOrEqual(310);
    expect(best.end).toBeLessThanOrEqual(480);
    // meaning-only hit: no query word found, still counts as speech
    expect(best.wordsFound).toEqual([]);
    expect(best.speechHit).toBe(true);
  });
  it('marks a code-only match as a screen hit, not speech', () => {
    const ws = rankWindows(fixtureIndex(), q('group by'));
    const hits = ws.filter((w) => w.score > 0);
    expect(hits.length).toBeGreaterThan(0);
    for (const w of hits) {
      expect(w.screenHit).toBe(true);
      expect(w.speechHit).toBe(false);
      expect(w.wordsFound).toEqual(['group']);
    }
  });
  it('boosts screen matches × screenBoost × codeBoost for code queries', () => {
    const L = 'L' as LectureId;
    const seg = (i: number, source: 'speech' | 'screen', text: string): Segment =>
      ({
        id: `L/seg/${i}` as SegmentId,
        lectureId: L,
        source,
        tag: source === 'speech' ? 'said' : 'code',
        start: i * 30,
        end: i * 30 + 20,
        text,
        textPhonetic: '',
        lang: 'en',
      }) as Segment;
    const segs = [
      seg(0, 'speech', 'department total salary'),
      seg(1, 'screen', 'department total salary'),
    ];
    const wins: Window[] = segs.map((s, i) => ({
      id: `L/win/${i}` as WindowId,
      lectureId: L,
      start: s.start,
      end: s.end,
      segmentIds: [s.id],
      text: s.text,
      textPhonetic: 'x',
    }));
    const index = createLectureIndex(4);
    indexWindows(index, wins, segs);
    const plain = rankWindows(index, q('department total'));
    const code = rankWindows(index, { ...q('department total'), isCode: true });
    const ratio = (ws: typeof plain) => ws[1]!.score / ws[0]!.score;
    expect(ratio(plain)).toBeCloseTo(WEIGHTS.screenBoost, 6);
    expect(ratio(code)).toBeCloseTo(WEIGHTS.screenBoost * WEIGHTS.codeBoost, 6);
  });
  it('indexes windows that have no embedding yet (keyword stage while processing)', () => {
    const index = createLectureIndex(DIMS);
    indexWindows(
      index,
      WINDOWS.map((w) => ({ ...w, embedding: undefined })),
      SEGMENTS,
    );
    expect(top(rankWindows(index, q('inner join'))).start).toBeGreaterThanOrEqual(320);
  });
  it('leaves the window list untouched when Orama refuses the windows', () => {
    const index = createLectureIndex(DIMS);
    indexWindows(index, WINDOWS, SEGMENTS);
    expect(() => indexWindows(index, WINDOWS.slice(0, 1), SEGMENTS)).toThrow(/already exists/);
    const wrongDims = createLectureIndex(DIMS);
    const short = WINDOWS.map((w) => ({ ...w, embedding: new Float32Array(DIMS - 1) }));
    expect(() => indexWindows(wrongDims, short, SEGMENTS)).toThrow();
    expect(index.windows).toHaveLength(WINDOWS.length);
    expect(wrongDims.windows).toHaveLength(0);
  });
});

describe('singular', () => {
  it.each([
    ['joins', 'join'],
    ['classes', 'class'],
    ['queries', 'query'],
    ['indexes', 'index'],
    ['process', 'process'],
    ['analysis', 'analysis'],
    ['status', 'status'],
    ['bus', 'bus'],
    ['paise', 'paise'],
    ['जॉइन्स', 'जॉइन्स'],
  ])('%s → %s', (w, s) => expect(singular(w)).toBe(s));
});
