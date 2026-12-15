import { describe, expect, it } from 'vitest';
import { findMoments } from './moments';

// 25 s windows every 12.5 s over 5 minutes, all low-scoring by default.
const windows = Array.from({ length: 24 }, (_, i) => ({
  start: i * 12.5,
  end: i * 12.5 + 25,
  score: 0.1,
  text: 'filler talk',
}));
const set = (from: number, to: number, score: number, text: string) => {
  for (let i = from; i <= to; i++) Object.assign(windows[i]!, { score, text });
};

describe('findMoments', () => {
  set(2, 8, 0.9, 'group by matlab rows ko group karna, samjho why we need it');
  set(18, 18, 0.7, 'and group by again');

  const m = findMoments(windows);
  it('merges neighbouring hits into one span and keeps the lone hit separate', () => {
    expect(m).toHaveLength(2);
    expect(m[0]!.start).toBe(25);
  });
  it('labels the long taught span EXPLAINED and the lone short one MENTIONED, best first', () => {
    expect(m.map((x) => x.depth)).toEqual(['EXPLAINED', 'MENTIONED']);
  });
  it('jumps 2 s before the best line', () => {
    expect(m[0]!.jumpAt).toBe(23);
  });
});
