import { describe, expect, it } from 'vitest';
import { tagFrame } from './tag';

describe('tagFrame', () => {
  it.each([
    ['SELECT dept, COUNT(*) FROM emp GROUP BY dept;', 'code'],
    ['def fact(n):\n    return n * fact(n-1)', 'code'],
    ['Recursion\nBase case and recursive case', 'slide'],
    ['', 'picture'],
  ])('tags %j as %s', (text, tag) => {
    expect(tagFrame(text)).toBe(tag);
  });
});
