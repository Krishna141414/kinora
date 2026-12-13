import { describe, expect, it } from 'vitest';
import { buildWindows } from './windows';

const segs = [0, 1, 2, 3].map((i) => ({ start: i * 10, end: i * 10 + 10, text: `s${i}` }));

describe('buildWindows', () => {
  it('makes 25 s windows with 50% overlap that list their segments', () => {
    const w = buildWindows(segs);
    expect(w.map((x) => x.start)).toEqual([0, 12.5, 25]);
    expect(w.map((x) => x.segmentIdx)).toEqual([
      [0, 1, 2],
      [1, 2, 3],
      [2, 3],
    ]);
    expect(w[0]!.text).toBe('s0 s1 s2');
    expect(w.at(-1)!.end).toBe(40);
  });
  it('returns nothing for no segments', () => {
    expect(buildWindows([])).toEqual([]);
  });
});
