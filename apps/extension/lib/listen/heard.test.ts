import { describe, expect, it } from 'vitest';
import { mergeHeard, type Stamp, toVideoTime } from './heard';

const s = (t: number, videoTime: number, o: Partial<Stamp> = {}): Stamp => ({ t, videoTime, rate: 1, paused: false, isAd: false, ...o });

describe('toVideoTime', () => {
  it('moves on from the last stamp at the playback rate', () => {
    expect(toVideoTime(1000, [s(0, 10, { rate: 2 })])).toBe(12);
    expect(toVideoTime(1500, [s(0, 10), s(1000, 11)])).toBe(11.5);
  });
  it('is null while paused, during an ad, or before any stamp', () => {
    expect(toVideoTime(1000, [s(0, 10, { paused: true })])).toBeNull();
    expect(toVideoTime(1000, [s(0, 10, { isAd: true })])).toBeNull();
    expect(toVideoTime(1000, [s(2000, 10)])).toBeNull();
    expect(toVideoTime(1000, [])).toBeNull();
  });
});

describe('mergeHeard', () => {
  it('replaces text heard again after a seek back', () => {
    expect(mergeHeard([{ start: 0, end: 10, text: 'a' }], { start: 5, end: 15, text: 'b' })).toEqual([{ start: 5, end: 15, text: 'b' }]);
  });
  it('keeps non-overlapping stretches sorted by start', () => {
    expect(mergeHeard([{ start: 20, end: 30, text: 'b' }], { start: 0, end: 10, text: 'a' })).toEqual([
      { start: 0, end: 10, text: 'a' },
      { start: 20, end: 30, text: 'b' },
    ]);
  });
  it('treats touching stretches as separate', () => {
    expect(mergeHeard([{ start: 0, end: 10, text: 'a' }], { start: 10, end: 20, text: 'b' })).toHaveLength(2);
  });
});
