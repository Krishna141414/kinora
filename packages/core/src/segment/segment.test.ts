import { describe, expect, it } from 'vitest';
import {
  buildWindows,
  cuesToSegments,
  detectLang,
  isPunctuated,
  toPhoneticKey,
  type Cue,
  type LectureId,
  type Segment,
} from '../index';

const L = 'L1' as LectureId;
const span = (s: { start: number; end: number }) => s.end - s.start;
const cue = (start: number, end: number, text: string): Cue => ({ start, end, text });

describe('isPunctuated', () => {
  it('is true when at least 10% of cues end a sentence (incl. Devanagari danda)', () => {
    expect(isPunctuated([cue(0, 1, 'a'), cue(1, 2, 'b।')])).toBe(true);
    expect(isPunctuated(Array.from({ length: 11 }, (_, i) => cue(i, i + 1, i ? 'x' : 'x.')))).toBe(
      false,
    );
  });
});

describe('cuesToSegments', () => {
  it('merges punctuated cues into sentences', () => {
    const segs = cuesToSegments(
      [
        cue(0, 3, 'Aaj hum joins padhenge.'),
        cue(3, 6, 'Pehle inner join'),
        cue(6, 9, 'samajhte hain.'),
        cue(9, 12, 'Phir left join.'),
      ],
      { lectureId: L },
    );
    expect(segs.map((s) => [s.start, s.end, s.text])).toEqual([
      [0, 3, 'Aaj hum joins padhenge.'],
      [3, 9, 'Pehle inner join samajhte hain.'],
      [9, 12, 'Phir left join.'],
    ]);
  });
  it('never makes a segment longer than 15 s', () => {
    const cues = Array.from({ length: 8 }, (_, i) =>
      cue(i * 3, i * 3 + 3, i === 7 ? 'end.' : `w${i}`),
    );
    const segs = cuesToSegments(cues, { lectureId: L });
    expect(segs.map((s) => [s.start, s.end])).toEqual([
      [0, 15],
      [15, 24],
    ]);
  });
  it('splits one long cue at sentence ends, then at words, keeping all text and time', () => {
    const text =
      'First we define a relation. Then we look at every functional dependency in the table and remove the partial ones step by step until nothing is left';
    const segs = cuesToSegments([cue(0, 40, text)], { lectureId: L });
    expect(segs.every((s) => span(s) <= 15)).toBe(true);
    expect(segs.length).toBeGreaterThanOrEqual(3);
    expect(segs[0]!.text).toBe('First we define a relation.');
    expect(segs.map((s) => s.text).join(' ')).toBe(text);
    expect(segs[0]!.start).toBe(0);
    expect(segs.at(-1)!.end).toBe(40);
    segs.slice(1).forEach((s, i) => expect(s.start).toBeCloseTo(segs[i]!.end, 6));
  });
  it('splits auto captions (no punctuation) on pauses of 1 s or more', () => {
    const segs = cuesToSegments(
      [cue(0, 2, 'aaj hum'), cue(2, 4, 'joins'), cue(5.5, 7, 'padhenge')],
      {
        lectureId: L,
      },
    );
    expect(segs.map((s) => s.text)).toEqual(['aaj hum joins', 'padhenge']);
  });
  it('splits auto captions without pauses at the 15 s cap', () => {
    const cues = Array.from({ length: 10 }, (_, i) => cue(i * 2, i * 2 + 2, `w${i}`));
    expect(cuesToSegments(cues, { lectureId: L }).map((s) => [s.start, s.end])).toEqual([
      [0, 14],
      [14, 20],
    ]);
  });
  it('fills ids, phonetic keys, language and the speech source', () => {
    const segs = cuesToSegments([cue(0, 2, 'आज हम joins पढ़ेंगे.'), cue(2, 4, 'Inner join.')], {
      lectureId: L,
      startIndex: 5,
    });
    expect(segs[0]).toMatchObject({
      id: 'L1/seg/5',
      lectureId: 'L1',
      source: 'speech',
      tag: 'said',
      lang: 'hi',
      textPhonetic: toPhoneticKey('आज हम joins पढ़ेंगे.'),
    });
    expect(segs[1]!.id).toBe('L1/seg/6');
  });
  it('returns [] for no cues', () => {
    expect(cuesToSegments([], { lectureId: L })).toEqual([]);
  });
});

describe('detectLang', () => {
  it.each([
    ['आज हम पढ़ेंगे', 'hi'],
    ['aaj hum SQL joins पढ़ेंगे', 'mixed'],
    ['inner join returns matching rows', 'en'],
  ] as const)('%s → %s', (t, lang) => expect(detectLang(t)).toBe(lang));
});

describe('buildWindows', () => {
  const seg = (
    i: number,
    start: number,
    end: number,
    source: Segment['source'] = 'speech',
  ): Segment =>
    ({
      id: `L1/seg/${i}`,
      lectureId: L,
      source,
      tag: source === 'speech' ? 'said' : 'code',
      start,
      end,
      text: `t${i}`,
      textPhonetic: `t${i}`,
      lang: 'en',
    }) as Segment;
  const every5 = Array.from({ length: 12 }, (_, i) => seg(i, i * 5, i * 5 + 5));

  it('makes 25 s windows stepping 12.5 s, the last one reaching the end', () => {
    const w = buildWindows(every5, { lectureId: L });
    expect(w.map((x) => [x.start, x.end])).toEqual([
      [0, 25],
      [12.5, 37.5],
      [25, 50],
      [37.5, 60],
    ]);
    expect(w.map((x) => x.id)).toEqual(['L1/win/0', 'L1/win/1', 'L1/win/2', 'L1/win/3']);
  });
  it('keeps the exact overlapping segment ids, text and phonetic text', () => {
    const w = buildWindows(every5, { lectureId: L })[1]!;
    expect(w.segmentIds).toEqual([
      'L1/seg/2',
      'L1/seg/3',
      'L1/seg/4',
      'L1/seg/5',
      'L1/seg/6',
      'L1/seg/7',
    ]);
    expect(w.text).toBe('t2 t3 t4 t5 t6 t7');
    expect(w.textPhonetic).toBe(toPhoneticKey(w.text));
  });
  it('includes screen segments, ordered by time', () => {
    const w = buildWindows([seg(0, 0, 10), seg(1, 2, 3, 'screen')], { lectureId: L })[0]!;
    expect(w.segmentIds).toEqual(['L1/seg/0', 'L1/seg/1']);
  });
  it('skips stretches with no segments, numbering windows without gaps', () => {
    const w = buildWindows([seg(0, 0, 10), seg(1, 100, 110)], { lectureId: L });
    expect(w.every((x) => x.segmentIds.length > 0)).toBe(true);
    expect(w.map((x) => x.id)).toEqual(w.map((_, i) => `L1/win/${i}`));
  });
  it('returns [] for no segments', () => {
    expect(buildWindows([], { lectureId: L })).toEqual([]);
  });
  it('rejects settings that would never move forward (overlap outside [0, 1), size ≤ 0)', () => {
    for (const bad of [{ overlap: 1 }, { overlap: 1.5 }, { overlap: -0.1 }, { overlap: NaN }])
      expect(() => buildWindows(every5, { lectureId: L, ...bad })).toThrow(
        /overlap must be at least 0 and below 1/,
      );
    for (const sizeSec of [0, -5, NaN])
      expect(() => buildWindows(every5, { lectureId: L, sizeSec })).toThrow(
        /sizeSec must be above 0/,
      );
    expect(buildWindows(every5, { lectureId: L, overlap: 0 })).toHaveLength(3);
  });
});
