import { describe, expect, it } from 'vitest';
import { packWindows, silenceGaps, toRegions } from './regions';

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

describe('packWindows', () => {
  const r = (start: number, end: number) => ({ start, end });
  it('packs neighbouring regions into one window up to maxSec', () => {
    expect(packWindows([r(0, 5), r(6, 12), r(13, 40)], 28, 2)).toEqual([r(0, 12), r(13, 40)]);
  });
  it('splits a region longer than maxSec into overlapping pieces', () => {
    expect(packWindows([r(10, 70)], 28, 2)).toEqual([r(10, 38), r(36, 64), r(62, 70)]);
  });
});

describe('silenceGaps', () => {
  it('returns the gaps between regions and at both ends, dropping short ones', () => {
    const regions = [
      { start: 2, end: 5 },
      { start: 5.5, end: 9 },
    ];
    expect(silenceGaps(regions, 12, 1)).toEqual([
      { start: 0, end: 2 },
      { start: 9, end: 12 },
    ]);
  });
});
