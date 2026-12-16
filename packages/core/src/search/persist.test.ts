import { describe, expect, it } from 'vitest';
import { findMoments } from '../moments/index';
import { segmentTopics } from '../topics/index';
import { DIMS, LECTURE_ID, SEGMENTS, WINDOWS, topicVector } from './__fixtures__/lecture';
import { createLectureIndex, indexWindows, type LectureIndex } from './lecture-index';
import { restoreIndex, serialiseIndex } from './persist';
import { prepareQuery } from './query';
import { rankWindows } from './rank';

const TOPICS = segmentTopics(WINDOWS, { lectureId: LECTURE_ID });
const QUERIES: [string, Float32Array | undefined][] = [
  ['normalization', undefined],
  ['joins kaise kaam karte', undefined],
  ['नॉर्मलाइज़ेशन', undefined],
  ['index', topicVector(3)],
  ['transaction rollback', topicVector(4)],
];

const answers = (index: LectureIndex) =>
  QUERIES.map(([text, vector]) => {
    const query = prepareQuery(text, { subject: 'sql' });
    const windows = rankWindows(index, query, vector);
    const moments = findMoments({
      lectureId: LECTURE_ID,
      windows,
      segments: SEGMENTS,
      topicSegments: TOPICS,
      query,
    });
    return { windows, moments };
  });

describe('serialiseIndex / restoreIndex', () => {
  it('a restored index answers 5 queries exactly like the original', async () => {
    const index = createLectureIndex(DIMS);
    indexWindows(index, WINDOWS, SEGMENTS);
    const snapshot = await serialiseIndex(index);
    expect(typeof snapshot).toBe('string');
    const restored = await restoreIndex(snapshot);
    if (!restored) throw new Error('restore failed');
    expect(restored.dims).toBe(DIMS);
    expect(restored.windows).toEqual(index.windows);
    const before = answers(index);
    expect(before.some((a) => a.moments.moments.length > 0)).toBe(true);
    expect(answers(restored)).toEqual(before);
  });
  it('a damaged or foreign snapshot gives null (rebuild from rows), not a crash', async () => {
    const bad = [
      '',
      'not json',
      '{}',
      'null',
      JSON.stringify({ v: 1, dims: 8, windows: [], orama: '{"x":' }),
    ];
    for (const s of bad) expect(await restoreIndex(s), s).toBeNull();
  });
});
