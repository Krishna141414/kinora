import { persist, restore } from '@orama/plugin-data-persistence';
import { z } from 'zod';
import { WindowIdSchema } from '../types/ids';
import type { LectureIndex } from './lecture-index';

const SnapshotSchema = z.object({
  v: z.literal(1),
  dims: z.number().int().positive(),
  windows: z.array(
    z.object({
      id: WindowIdSchema,
      start: z.number(),
      end: z.number(),
      speechText: z.string(),
      screenText: z.string(),
    }),
  ),
  orama: z.string(),
});

/**
 * One lecture's index → a string for the `indexes` table (ARCHITECTURE §7: saved every ~2 min of
 * processed audio). Only our own snapshots are restored; Packs are always re-indexed.
 */
export async function serialiseIndex(index: LectureIndex): Promise<string> {
  const orama = await persist(index.db, 'json');
  if (typeof orama !== 'string') throw new TypeError('Orama json persistence returned binary.');
  return JSON.stringify({ v: 1, dims: index.dims, windows: index.windows, orama });
}

/** Inverse of {@link serialiseIndex}. `null` = damaged or foreign snapshot: rebuild from rows. */
export async function restoreIndex(snapshot: string): Promise<LectureIndex | null> {
  try {
    const s = SnapshotSchema.safeParse(JSON.parse(snapshot));
    if (!s.success) return null;
    const db: LectureIndex['db'] = await restore('json', s.data.orama);
    return { db, dims: s.data.dims, windows: s.data.windows };
  } catch {
    return null;
  }
}
