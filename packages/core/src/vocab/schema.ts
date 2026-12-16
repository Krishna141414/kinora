import { z } from 'zod';
import { SUBJECTS } from '../types/lecture';

const unique = (terms: string[]) =>
  new Set(terms.map((t) => t.toLowerCase())).size === terms.length;
const Abbreviations = z.record(
  z.string().regex(/^[A-Z0-9]{2,6}$/),
  z.array(z.string().min(1)).min(1),
);

/** A built-in subject list (`packages/core/vocab/<subject>.json`). */
export const VocabFileSchema = z.object({
  subject: z.enum(SUBJECTS),
  status: z.enum(['curated', 'sourced']),
  source: z
    .object({ name: z.string(), version: z.string(), licence: z.string(), url: z.url() })
    .optional(),
  terms: z.array(z.string().min(1)).min(80).max(200).refine(unique, 'Terms must be unique'),
  meshIds: z.record(z.string(), z.string()).optional(),
  abbreviations: Abbreviations,
  // Standard abbreviations the source doesn't list, kept apart so provenance stays honest.
  abbreviationsCurated: Abbreviations.optional(),
});
export type VocabFile = z.infer<typeof VocabFileSchema>;

/** A subject's words as search and post-correction use them (both abbreviation maps merged). */
export type Vocab = {
  subject: VocabFile['subject'];
  status: VocabFile['status'];
  source?: VocabFile['source'];
  terms: string[];
  abbreviations: Record<string, string[]>;
};

export const CuesSchema = z.object({
  teach: z.array(z.string().min(1)),
  example: z.array(z.string().min(1)),
});
