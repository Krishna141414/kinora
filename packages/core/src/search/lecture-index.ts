import { create, insertMultiple, type Orama } from '@orama/orama';
import { toPhoneticKey, toRoman } from '../phonetic/phonetic';
import type { WindowId } from '../types/ids';
import type { Segment, Window } from '../types/rows';

type IndexSchema = {
  id: 'string';
  text: 'string';
  textPhonetic: 'string';
  embedding: `vector[${number}]`;
};

/** What a window keeps in the index besides the searchable fields (stored, not indexed). */
export type IndexedWindow = {
  id: WindowId;
  start: number;
  end: number;
  speechText: string;
  screenText: string;
};

/** One lecture's Orama index plus the window list in time order. */
export type LectureIndex = { db: Orama<IndexSchema>; dims: number; windows: IndexedWindow[] };

/**
 * Empty index for one lecture; `dims` = the embedding model's vector size.
 * @example const index = createLectureIndex(384)
 */
export function createLectureIndex(dims: number): LectureIndex {
  const db = create({
    schema: { id: 'string', text: 'string', textPhonetic: 'string', embedding: `vector[${dims}]` },
  }) as Orama<IndexSchema>;
  return { db, dims, windows: [] };
}

/**
 * Adds windows. Orama's default tokenizer drops Devanagari, so `text` is indexed romanised
 * (`toRoman`), next to the phonetic key; queries are romanised the same way.
 * @example indexWindows(index, windows, segments)
 */
export function indexWindows(
  index: LectureIndex,
  windows: readonly Window[],
  segments: readonly Segment[],
): void {
  const byId = new Map(segments.map((s) => [s.id as string, s]));
  const metas: IndexedWindow[] = [];
  const docs = windows.map((w) => {
    const segs = w.segmentIds.map((id) => byId.get(id)).filter((s) => s !== undefined);
    const of = (src: Segment['source']) =>
      segs
        .filter((s) => s.source === src)
        .map((s) => s.text)
        .join(' ');
    const meta: IndexedWindow = {
      id: w.id,
      start: w.start,
      end: w.end,
      speechText: of('speech'),
      screenText: of('screen'),
    };
    metas.push(meta);
    return {
      ...meta,
      text: toRoman(w.text),
      textPhonetic: w.textPhonetic || toPhoneticKey(w.text),
      ...(w.embedding && { embedding: Array.from(w.embedding) }),
    };
  });
  insertMultiple(index.db, docs as never);
  // Only after Orama accepted them (it throws on a duplicate id or a wrong vector size).
  index.windows.push(...metas);
  index.windows.sort((a, b) => a.start - b.start);
}
