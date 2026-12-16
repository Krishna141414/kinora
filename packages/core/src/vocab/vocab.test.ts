import { describe, expect, it } from 'vitest';
import {
  CUES,
  STOPWORDS,
  SUBJECTS,
  VocabFileSchema,
  getVocab,
  mergeCustomTerms,
  postCorrect,
} from '../index';
import { BUILT_IN_VOCAB } from './load';

const REQUIRED: Record<string, string[]> = {
  sql: ['SQL', 'DBMS', 'DDL', 'DML', 'CTE'],
  dsa: ['BFS', 'DFS', 'DP'],
  webdev: ['API', 'DOM'],
  'ml-ai': ['CNN', 'RNN', 'LLM', 'RAG'],
  'medical-physio': ['ACL', 'PCL', 'ROM', 'MMT', 'TENS'],
};

describe('built-in vocab files', () => {
  it.each(SUBJECTS)('%s validates with 80–200 unique terms', (subject) => {
    const file = VocabFileSchema.parse(BUILT_IN_VOCAB[subject]);
    expect(file.subject).toBe(subject);
    expect(file.terms.length).toBeGreaterThanOrEqual(80);
    expect(file.terms.length).toBeLessThanOrEqual(200);
    expect(new Set(file.terms.map((t) => t.toLowerCase())).size).toBe(file.terms.length);
  });
  it.each(Object.entries(REQUIRED))('%s has its abbreviations', (subject, abbrs) => {
    const v = getVocab(subject as (typeof SUBJECTS)[number]);
    for (const a of abbrs) expect(v.abbreviations[a]?.length, a).toBeGreaterThan(0);
  });
  it('expands every abbreviation to text (DDL → data definition language)', () => {
    expect(getVocab('sql').abbreviations.DDL).toContain('data definition language');
    expect(getVocab('medical-physio').abbreviations.ACL).toContain('anterior cruciate ligament');
  });
  it('credits MeSH in the medical list', () => {
    const m = getVocab('medical-physio');
    expect(m.status).toBe('sourced');
    expect(m.source).toMatchObject({ name: expect.stringContaining('MeSH'), version: '2026' });
    expect(m.source?.licence).toMatch(/National Library of Medicine/);
  });
  it('rejects a file with too few terms or duplicates', () => {
    const good = BUILT_IN_VOCAB.sql;
    expect(VocabFileSchema.safeParse({ ...good, terms: good.terms.slice(0, 10) }).success).toBe(
      false,
    );
    expect(
      VocabFileSchema.safeParse({ ...good, terms: [...good.terms.slice(0, 99), good.terms[0]] })
        .success,
    ).toBe(false);
  });
});

describe('mergeCustomTerms', () => {
  it('adds the user terms once, case-insensitively', () => {
    const v = mergeCustomTerms(getVocab('sql'), [
      'Window Function',
      'SELECT',
      '  ',
      'window function',
    ]);
    const lower = v.terms.map((t) => t.toLowerCase());
    expect(lower.filter((t) => t === 'window function')).toHaveLength(1);
    expect(lower.filter((t) => t === 'select')).toHaveLength(1);
    expect(v.terms).not.toContain('  ');
  });
});

describe('cues and stopwords', () => {
  it('has English and Hinglish teach and example cues, without question words', () => {
    expect(CUES.teach).toEqual(expect.arrayContaining(['matlab', 'samjho', 'basically']));
    expect(CUES.teach).not.toEqual(expect.arrayContaining(['how', 'why']));
    expect(CUES.example).toEqual(expect.arrayContaining(['example', 'maan lo', 'suppose']));
  });
  it('has English and Hinglish stopwords', () => {
    for (const w of ['the', 'is', 'hai', 'ka', 'aur', 'mein', 'है', 'का'])
      expect(STOPWORDS.has(w), w).toBe(true);
    expect(STOPWORDS.has('join')).toBe(false);
  });
});

describe('postCorrect', () => {
  const words = (s: string) => s.split(' ');
  it('fixes a misheard multi-word term within one phonetic edit', () => {
    const r = postCorrect(words('ab hum group buy lagayenge'), ['GROUP BY']);
    expect(r.words).toEqual(['ab', 'hum', 'GROUP BY', 'lagayenge']);
    expect(r.changes).toEqual([{ i: 2, from: 'group buy', to: 'GROUP BY' }]);
  });
  it('fixes a single word only on an exact key match', () => {
    expect(postCorrect(words('the fovia is in the retina'), ['fovea']).words[1]).toBe('fovea');
  });
  it('never changes a heard word shorter than 4 letters (few ↛ fovea)', () => {
    expect(postCorrect(words('a few more slides'), ['fovea']).changes).toEqual([]);
  });
  it('leaves a word the speaker uses 3+ times', () => {
    const r = postCorrect(words('fovia fovia fovia'), ['fovea']);
    expect(r.changes).toEqual([]);
  });
  it('ignores terms under 4 letters', () => {
    expect(postCorrect(words('the sequel query'), ['SQL']).changes).toEqual([]);
  });
  it('leaves a plural of the term as it was said (ganglion cells ↛ ganglion cell)', () => {
    expect(postCorrect(words('the ganglion cells fire'), ['ganglion cell']).changes).toEqual([]);
    expect(postCorrect(words('ganglian cell'), ['ganglion cell']).words).toEqual(['ganglion cell']);
  });
});
