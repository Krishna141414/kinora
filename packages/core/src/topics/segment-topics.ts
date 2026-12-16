import type { LectureId, TopicSegmentId } from '../types/ids';
import type { TopicSegment, Window } from '../types/rows';

/** TextTiling settings (ARCHITECTURE §5.8). */
export const TOPIC_CONFIG = { blockWindows: 3, depthStd: 0.5, minSegmentSec: 60 } as const;

const dot = (a: Float32Array, b: Float32Array) => a.reduce((s, x, i) => s + x * b[i]!, 0);
const unit = (v: Float32Array) => {
  const n = Math.hypot(...v);
  return n ? v.map((x) => x / n) : v;
};
const mean = (vs: Float32Array[]) => {
  const out = new Float32Array(vs[0]?.length ?? 0);
  for (const v of vs) v.forEach((x, i) => (out[i]! += x));
  return unit(out);
};

/**
 * Splits a lecture into topic segments: TextTiling on window embeddings (blocks of 3 windows
 * each side, boundary where the depth score > mean + 0.5·std), plus `titles` (slide titles or
 * YouTube chapters); no segment shorter than 60 s. Without embeddings: one segment.
 * @example segmentTopics(windows, { lectureId, titles: chapters })
 */
export function segmentTopics(
  windows: readonly Window[],
  o: { lectureId: LectureId; titles?: readonly { t: number; title: string }[] },
): TopicSegment[] {
  const ws = [...windows].sort((a, b) => a.start - b.start);
  if (!ws.length) return [];
  const start = ws[0]!.start;
  const end = Math.max(...ws.map((w) => w.end));
  const vecs = ws.every((w) => w.embedding) ? ws.map((w) => w.embedding!) : null;

  const candidates: { t: number; strength: number }[] = [];
  if (vecs && ws.length > 1) {
    const B = TOPIC_CONFIG.blockWindows;
    const sims = ws.map((_, i) =>
      i === 0 ? 1 : dot(mean(vecs.slice(Math.max(0, i - B), i)), mean(vecs.slice(i, i + B))),
    );
    const depth = sims.map((s, i) => {
      if (i === 0) return 0;
      let l = i;
      while (l > 1 && sims[l - 1]! >= sims[l]!) l--;
      let r = i;
      while (r < sims.length - 1 && sims[r + 1]! >= sims[r]!) r++;
      return sims[l]! - s + (sims[r]! - s);
    });
    const gaps = depth.slice(1);
    const m = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const sd = Math.sqrt(gaps.reduce((a, b) => a + (b - m) ** 2, 0) / gaps.length);
    for (let i = 1; i < ws.length; i++) {
      const d = depth[i]!;
      const isPeak = d > (depth[i - 1] ?? 0) && d >= (depth[i + 1] ?? 0);
      if (isPeak && d > m + TOPIC_CONFIG.depthStd * sd)
        candidates.push({ t: (ws[i - 1]!.end + ws[i]!.start) / 2, strength: d });
    }
  }

  // Titles first (in time order), then the strongest TextTiling boundaries, all ≥ 60 s apart.
  const kept: number[] = [];
  const fits = (t: number) =>
    [start, end, ...kept].every((b) => Math.abs(t - b) >= TOPIC_CONFIG.minSegmentSec);
  for (const { t } of [...(o.titles ?? [])].sort((a, b) => a.t - b.t)) if (fits(t)) kept.push(t);
  for (const c of candidates.sort((a, b) => b.strength - a.strength)) if (fits(c.t)) kept.push(c.t);
  const edges = [start, ...kept.sort((a, b) => a - b), end];

  return edges.slice(0, -1).map((s, i) => {
    const e = edges[i + 1]!;
    const inside = ws.filter((w) => (w.start + w.end) / 2 >= s && (w.start + w.end) / 2 < e);
    const title = o.titles?.find((x) => x.t >= s && x.t < e)?.title;
    return {
      id: `${o.lectureId}/tseg/${i}` as TopicSegmentId,
      lectureId: o.lectureId,
      start: s,
      end: e,
      ...(title !== undefined && { title }),
      centroid: vecs && inside.length ? mean(inside.map((w) => w.embedding!)) : new Float32Array(0),
    };
  });
}
