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
  // Spike E: one-edit matches on single words rewrote "what"→WHERE, "karta"→COUNT (126 false
  // changes in a lecture with no SQL), so single words need an exact phonetic match.
  it('does not rewrite a single word that is only one edit away', () => {
    expect(postCorrect(['what', 'is', 'this'], ['WHERE']).changes).toEqual([]);
  });
  it('rewrites a rare single word whose phonetic key matches exactly', () => {
    expect(postCorrect(['seleckt', 'name'], ['SELECT']).words).toEqual(['SELECT', 'name']);
  });
  it('leaves a single word the speaker uses 3+ times (a real word, not a mishearing)', () => {
    expect(postCorrect(['seleckt', 'a', 'seleckt', 'b', 'seleckt'], ['SELECT']).changes).toEqual(
      [],
    );
  });
  it('treats trailing punctuation as the same word, not a change', () => {
    expect(postCorrect(['having.'], ['HAVING']).changes).toEqual([]);
  });
});
