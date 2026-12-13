import { describe, expect, it } from 'vitest';
import { postCorrect } from './subject';

describe('postCorrect', () => {
  it('replaces a misheard multi-word term and records the change for undo', () => {
    expect(postCorrect(['grup', 'bai', 'clause'], ['GROUP BY', 'HAVING'])).toEqual({
      words: ['GROUP BY', 'clause'],
      changes: [{ i: 0, from: 'grup bai', to: 'GROUP BY' }],
    });
  });
  it('leaves a word that is already the term alone', () => {
    expect(postCorrect(['having'], ['HAVING'])).toEqual({ words: ['having'], changes: [] });
  });
  it('never applies a term shorter than 4 letters', () => {
    expect(postCorrect(['some'], ['SUM']).changes).toEqual([]);
  });
});
