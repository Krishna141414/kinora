import { describe, expect, it } from 'vitest';
import { dedupeSeam } from './seam';

const w = (text: string, start: number, end: number) => ({ text, start, end });

describe('dedupeSeam', () => {
  it('drops words repeated across a chunk seam', () => {
    const prev = [w('the', 28.8, 29.1), w('group', 29.1, 29.4), w('by', 29.4, 29.8)];
    const next = [w('group', 29.2, 29.5), w('by', 29.5, 29.9), w('clause', 30.0, 30.4)];
    expect(dedupeSeam(prev, next)).toEqual([w('clause', 30.0, 30.4)]);
  });
  it('keeps everything when the chunks do not overlap in time', () => {
    const prev = [w('group', 29.1, 29.4), w('by', 29.4, 29.8)];
    const next = [w('group', 30.0, 30.3), w('by', 30.3, 30.6)];
    expect(dedupeSeam(prev, next)).toEqual(next);
  });
});
