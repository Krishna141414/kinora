import { describe, expect, it } from 'vitest';
import { dotLefts, sameVideo } from './dots';

describe('dotLefts', () => {
  it('places starts as fractions of the duration', () => expect(dotLefts([0, 30, 60], 60)).toEqual([0, 0.5, 1]));
  it('clamps past the end', () => expect(dotLefts([90, -5], 60)).toEqual([1, 0]));
  it('returns nothing without a usable duration', () => {
    expect(dotLefts([10], 0)).toEqual([]);
    expect(dotLefts([10], NaN)).toEqual([]);
    expect(dotLefts([10], Infinity)).toEqual([]);
  });
});

describe('sameVideo', () => {
  it('matches only two equal ids', () => {
    expect(sameVideo('a', 'a')).toBe(true);
    expect(sameVideo('a', null)).toBe(false);
    expect(sameVideo(null, null)).toBe(false);
  });
});
