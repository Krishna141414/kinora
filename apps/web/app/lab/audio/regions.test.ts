import { describe, expect, it } from 'vitest';
import { toRegions } from './regions';

// 0.1 s frames; 1 = speech.
const p = (s: string) => [...s].map(Number);
const opts = { threshold: 0.5, mergeGapSec: 0.6, padSec: 0.2, minSec: 0.3 };
const round = (r: { start: number; end: number }[]) =>
  r.map(({ start, end }) => ({ start: +start.toFixed(2), end: +end.toFixed(2) }));

describe('toRegions', () => {
  it('merges speech separated by a short gap and pads, clamped to the audio', () => {
    expect(round(toRegions(p('0011100011000000'), 0.1, opts))).toEqual([{ start: 0, end: 1.2 }]);
  });
  it('keeps speech separated by a long gap apart', () => {
    expect(round(toRegions(p('1111000000001111'), 0.1, opts))).toEqual([
      { start: 0, end: 0.6 },
      { start: 1, end: 1.6 },
    ]);
  });
  it('drops blips shorter than minSec', () => {
    expect(toRegions(p('0000010000000000'), 0.1, opts)).toEqual([]);
  });
});
