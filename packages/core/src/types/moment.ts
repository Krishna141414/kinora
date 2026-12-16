import { z } from 'zod';
import { FrameIdSchema, MomentIdSchema } from './ids';
import { DEPTHS, TAGS } from './rows';

/** One result of All Moments (ARCHITECTURE §7.5). `depth: null` = below the label cut-off. */
export const MomentSchema = z.object({
  id: MomentIdSchema,
  start: z.number().nonnegative(),
  end: z.number().nonnegative(),
  jumpAt: z.number().nonnegative(),
  depth: z.enum(DEPTHS).nullable(),
  confidence: z.number().min(0).max(1),
  tags: z.array(z.enum(TAGS)),
  score: z.number(),
  /** Share of the query's content words found in the span (Spike D). */
  queryCoverage: z.number().min(0).max(1),
  preview: z.object({
    text: z.string(),
    highlights: z.array(z.tuple([z.number().int(), z.number().int()])),
  }),
  frameId: FrameIdSchema.optional(),
});
export type Moment = z.infer<typeof MomentSchema>;
