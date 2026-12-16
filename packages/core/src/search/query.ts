import { toPhoneticKey } from '../phonetic/phonetic';
import type { Subject } from '../types/lecture';
import { getVocab, mergeCustomTerms } from '../vocab/load';
import { STOPWORDS } from '../vocab/stopwords';

export type PreparedQuery = {
  /** NFC, lowercase, punctuation → spaces. */
  normalized: string;
  tokens: string[];
  /** Phonetic key of `normalized` (one key per token). */
  phonetic: string;
  /** Abbreviation ⇄ full form, lowercase (ACL → anterior cruciate ligament, and back). */
  expansions: string[];
  /** Tokens without stopwords: what query-word coverage counts. */
  contentWords: string[];
  /** Looks like a question about code → screen code matches get `codeBoost`. */
  isCode: boolean;
};

// Code keywords, and words people use when asking for code (EN + Hinglish).
const CODE_WORDS = new Set(
  'select from where group having def for while return function const let var print class import lambda void int code likha likhi likhe likhte wrote written syntax snippet program'.split(
    ' ',
  ),
);
const CODE_SYMBOLS = /=>|==|!=|[{};]|\(\)/;

/**
 * Normalise → phonetic key → abbreviation expansion → code detection (ARCHITECTURE §7.1;
 * embeddings are added by the caller).
 * @example prepareQuery('ACL tear', { subject: 'medical-physio' }).expansions // ['anterior cruciate ligament']
 */
export function prepareQuery(
  text: string,
  o: { subject: Subject; customTerms?: readonly string[] },
): PreparedQuery {
  const normalized = text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();
  const tokens = normalized ? normalized.split(' ') : [];
  const vocab = mergeCustomTerms(getVocab(o.subject), o.customTerms ?? []);
  const expansions = new Set<string>();
  for (const t of tokens)
    for (const e of vocab.abbreviations[t.toUpperCase()] ?? []) expansions.add(e.toLowerCase());
  const padded = ` ${normalized} `;
  for (const [abbr, forms] of Object.entries(vocab.abbreviations))
    if (forms.some((f) => padded.includes(` ${f.toLowerCase()} `)))
      expansions.add(abbr.toLowerCase());
  return {
    normalized,
    tokens,
    phonetic: toPhoneticKey(normalized),
    expansions: [...expansions],
    contentWords: tokens.filter((t) => !STOPWORDS.has(t)),
    isCode: CODE_SYMBOLS.test(text) || tokens.some((t) => CODE_WORDS.has(t)),
  };
}
