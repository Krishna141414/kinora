import { describe, expect, it } from 'vitest';
import {
  buildTopicIndex,
  getVocab,
  segmentTopics,
  toRoman,
  type LectureId,
  type Moment,
  type MomentId,
  type Segment,
  type SegmentId,
  type Window,
  type WindowId,
} from '../index';
import { LECTURE_ID, SEGMENTS, TOPIC_STARTS, WINDOWS } from '../search/__fixtures__/lecture';

const L = 'L' as LectureId;
/** 300 s, three topics (0–100, 100–200, 200–300), one-hot embeddings per topic. */
const threeTopics: Window[] = Array.from({ length: 23 }, (_, i) => {
  const start = i * 12.5;
  const mid = start + 12.5;
  const v = new Float32Array(4);
  v[Math.min(2, Math.floor(mid / 100))] = 1;
  return {
    id: `L/win/${i}` as WindowId,
    lectureId: L,
    start,
    end: Math.min(start + 25, 300),
    segmentIds: [],
    text: '',
    textPhonetic: '',
    embedding: v,
  };
});
const bounds = (segs: { start: number }[]) => segs.slice(1).map((s) => s.start);

describe('segmentTopics', () => {
  it('finds the boundaries of a synthetic 3-topic lecture', () => {
    const b = bounds(segmentTopics(threeTopics, { lectureId: L }));
    expect(b).toHaveLength(2);
    expect(Math.abs(b[0]! - 100)).toBeLessThanOrEqual(15);
    expect(Math.abs(b[1]! - 200)).toBeLessThanOrEqual(15);
  });
  it('finds the fixture lecture’s topic changes', () => {
    const b = bounds(segmentTopics(WINDOWS, { lectureId: LECTURE_ID }));
    // Intro (0–60 s) and summary (540–600 s) are exactly the 60 s minimum: a boundary found a
    // few seconds early there is rightly dropped. The inner boundaries must be found.
    for (const t of TOPIC_STARTS.slice(2, -1))
      expect(
        b.some((x) => Math.abs(x - t) <= 20),
        `near ${t}`,
      ).toBe(true);
  });
  it('lets a chapter or slide title force a boundary, and names the segment', () => {
    const segs = segmentTopics(threeTopics, { lectureId: L, titles: [{ t: 150, title: 'Heaps' }] });
    expect(bounds(segs)).toEqual([150]);
    expect(segs[1]!.title).toBe('Heaps');
  });
  it('never makes a topic segment shorter than 60 s', () => {
    const segs = segmentTopics(WINDOWS, {
      lectureId: LECTURE_ID,
      titles: [
        { t: 70, title: 'a' },
        { t: 100, title: 'b' },
      ],
    });
    expect(segs.every((s) => s.end - s.start >= 60)).toBe(true);
  });
  it('covers the lecture without gaps, with ids and unit centroids', () => {
    const segs = segmentTopics(WINDOWS, { lectureId: LECTURE_ID });
    expect(segs[0]!.start).toBe(0);
    expect(segs.at(-1)!.end).toBe(WINDOWS.at(-1)!.end);
    segs.slice(1).forEach((s, i) => expect(s.start).toBe(segs[i]!.end));
    expect(segs[0]!.id).toBe(`${LECTURE_ID}/tseg/0`);
    expect(Math.hypot(...segs[0]!.centroid)).toBeCloseTo(1, 5);
  });
  it('gives one segment when there are no embeddings yet', () => {
    const segs = segmentTopics(
      WINDOWS.map((w) => ({ ...w, embedding: undefined })),
      { lectureId: LECTURE_ID },
    );
    expect(segs).toHaveLength(1);
  });
});

describe('buildTopicIndex', () => {
  const fake = (label: string): Moment[] => [
    {
      id: `m-${label}` as MomentId,
      start: 1,
      end: 2,
      jumpAt: 0,
      depth: 'MENTIONED',
      confidence: 1,
      tags: ['said'],
      score: 1,
      queryCoverage: 1,
      preview: { text: '', highlights: [] },
    },
  ];
  const base = () => ({
    lectureId: LECTURE_ID,
    segments: SEGMENTS,
    windows: WINDOWS,
    topicSegments: segmentTopics(WINDOWS, { lectureId: LECTURE_ID }),
    slideTitles: [] as { t: number; text: string }[],
    subjectTerms: getVocab('sql').terms,
    findMoments: fake,
  });

  it('builds topics for a captions-only lecture (no slide titles)', () => {
    const topics = buildTopicIndex(base());
    const labels = topics.map((t) => t.label.toLowerCase());
    expect(labels).toContain('normalization');
    expect(labels).toContain('functional dependency');
    expect(topics.length).toBeLessThanOrEqual(80);
    expect(topics.filter((t) => t.source === 'phrase').every((t) => t.occurrences >= 2)).toBe(true);
    expect(topics.find((t) => t.label.toLowerCase() === 'normalization')!.moments).toEqual([
      { start: 1, end: 2, depth: 'MENTIONED' },
    ]);
  });
  it('always keeps slide titles', () => {
    const topics = buildTopicIndex({
      ...base(),
      slideTitles: [{ t: 62, text: 'Normal Forms Overview' }],
    });
    expect(topics.find((t) => t.label === 'Normal Forms Overview')?.source).toBe('slide');
  });
  it('merges near-duplicates by phonetic key (normalisation / normalization)', () => {
    const seg = (i: number, text: string): Segment =>
      ({
        id: `L/seg/${i}` as SegmentId,
        lectureId: L,
        source: 'speech',
        tag: 'said',
        start: i * 10,
        end: i * 10 + 10,
        text,
        textPhonetic: '',
        lang: 'en',
      }) as Segment;
    const segments = [
      'normalisation removes redundancy',
      'normalization removes redundancy',
      'normalisation again',
      'normalization again',
    ].map((t, i) => seg(i, t));
    const topics = buildTopicIndex({
      ...base(),
      segments,
      windows: [],
      topicSegments: [],
      subjectTerms: [],
    });
    expect(topics.filter((t) => /normali[sz]ation/i.test(t.label))).toHaveLength(1);
  });
  it('sorts a Devanagari label among Roman ones by its romanised key', () => {
    expect(toRoman('नॉर्मलाइज़ेशन') > 'join' && toRoman('नॉर्मलाइज़ेशन') < 'query').toBe(true);
    const topics = buildTopicIndex({ ...base(), slideTitles: [{ t: 10, text: 'नॉर्मलाइज़ेशन' }] });
    expect(topics.find((t) => t.label === 'नॉर्मलाइज़ेशन')!.sortKey).toBe(toRoman('नॉर्मलाइज़ेशन'));
  });
});
