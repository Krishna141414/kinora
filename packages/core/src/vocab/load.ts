import cuesJson from '../../vocab/cues.json' with { type: 'json' };
import dsa from '../../vocab/dsa.json' with { type: 'json' };
import general from '../../vocab/general.json' with { type: 'json' };
import medical from '../../vocab/medical-physio.json' with { type: 'json' };
import mlAi from '../../vocab/ml-ai.json' with { type: 'json' };
import sql from '../../vocab/sql.json' with { type: 'json' };
import webdev from '../../vocab/webdev.json' with { type: 'json' };
import type { Subject } from '../types/lecture';
import { CuesSchema, VocabFileSchema, type Vocab } from './schema';

/** Raw built-in files (validated on first use; the test suite validates every one). */
export const BUILT_IN_VOCAB = {
  general,
  sql,
  dsa,
  webdev,
  'ml-ai': mlAi,
  'medical-physio': medical,
} as const satisfies Record<Subject, unknown>;

const cache = new Map<Subject, Vocab>();

/**
 * The built-in list for a subject.
 * @example getVocab('sql').abbreviations.DDL // ['data definition language']
 */
export function getVocab(subject: Subject): Vocab {
  const hit = cache.get(subject);
  if (hit) return hit;
  const f = VocabFileSchema.parse(BUILT_IN_VOCAB[subject]);
  const v: Vocab = {
    subject: f.subject,
    status: f.status,
    ...(f.source && { source: f.source }),
    terms: f.terms,
    abbreviations: { ...f.abbreviationsCurated, ...f.abbreviations },
  };
  cache.set(subject, v);
  return v;
}

/**
 * The list plus the user's own subject words, without duplicates (case-insensitive).
 * @example mergeCustomTerms(getVocab('sql'), ['window function'])
 */
export function mergeCustomTerms(v: Vocab, custom: readonly string[]): Vocab {
  const seen = new Set(v.terms.map((t) => t.toLowerCase()));
  const extra: string[] = [];
  for (const raw of custom) {
    const t = raw.trim();
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    extra.push(t);
  }
  return { ...v, terms: [...v.terms, ...extra] };
}

/** Teach and example cues, English + Hinglish (ARCHITECTURE §7.4, without question words). */
export const CUES = CuesSchema.parse(cuesJson);
