import { describe, expect, it } from 'vitest';
import { normalizeForWer, wordErrorRate } from './wer';

describe('wordErrorRate', () => {
  it('is 0 for identical text', () => {
    expect(wordErrorRate('the cat sat', 'the cat sat')).toBe(0);
  });
  it('counts a substitution', () => {
    expect(wordErrorRate('the cat sat', 'the bat sat')).toBeCloseTo(1 / 3);
  });
  it('counts a deletion against the reference length', () => {
    expect(wordErrorRate('a b c d', 'a c d')).toBe(0.25);
  });
  it('ignores punctuation and case', () => {
    expect(wordErrorRate('Hello, World.', 'hello world')).toBe(0);
  });
});

describe('normalizeForWer', () => {
  it('keeps Devanagari words and apostrophes inside words', () => {
    expect(normalizeForWer("GROUP BY का use — it's easy!")).toEqual([
      'group',
      'by',
      'का',
      'use',
      "it's",
      'easy',
    ]);
  });
});
