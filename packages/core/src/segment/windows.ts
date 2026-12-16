import { toPhoneticKey } from '../phonetic/phonetic';
import type { LectureId, WindowId } from '../types/ids';
import type { Segment, Window } from '../types/rows';

/**
 * Search windows over speech + screen segments (ARCHITECTURE §5.7): `sizeSec` long, stepping
 * `sizeSec × (1 − overlap)`; the last one reaches the end. Stretches with no segment get no
 * window. Ids are `<lectureId>/win/<n>`; embeddings are added later by the embed worker.
 * @example buildWindows(segments, { lectureId }) // 25 s windows, 50 % overlap
 */
export function buildWindows(
  segments: readonly Segment[],
  o: { lectureId: LectureId; sizeSec?: number; overlap?: number },
): Window[] {
  const size = o.sizeSec ?? 25;
  const step = size * (1 - (o.overlap ?? 0.5));
  const sorted = [...segments].sort((a, b) => a.start - b.start);
  const total = Math.max(0, ...sorted.map((s) => s.end));
  const windows: Window[] = [];
  for (let start = 0; sorted.length; start += step) {
    const end = Math.min(start + size, total);
    const inside = sorted.filter((s) => s.start < end && s.end > start);
    if (inside.length) {
      const text = inside.map((s) => s.text).join(' ');
      windows.push({
        id: `${o.lectureId}/win/${windows.length}` as WindowId,
        lectureId: o.lectureId,
        start,
        end,
        segmentIds: inside.map((s) => s.id),
        text,
        textPhonetic: toPhoneticKey(text),
      });
    }
    if (end >= total) break;
  }
  return windows;
}
