// Spike B: per-frame speech probabilities → speech regions (both VAD candidates end here).

export type Region = { start: number; end: number };
export type RegionOpts = { threshold: number; mergeGapSec: number; padSec: number; minSec: number };
export const REGION_DEFAULTS: RegionOpts = {
  threshold: 0.5,
  mergeGapSec: 0.6,
  padSec: 0.2,
  minSec: 0.3,
};

export function toRegions(probs: number[], frameSec: number, o = REGION_DEFAULTS): Region[] {
  const raw: Region[] = [];
  probs.forEach((v, i) => {
    if (v < o.threshold) return;
    const last = raw.at(-1);
    if (last && last.end >= i * frameSec - 1e-9) last.end = (i + 1) * frameSec;
    else raw.push({ start: i * frameSec, end: (i + 1) * frameSec });
  });
  const merged: Region[] = [];
  for (const r of raw) {
    const last = merged.at(-1);
    if (last && r.start - last.end < o.mergeGapSec) last.end = r.end;
    else merged.push({ ...r });
  }
  const total = probs.length * frameSec;
  // Merge first, so a short word next to speech joins it; then drop isolated blips.
  return merged
    .filter((r) => r.end - r.start >= o.minSec - 1e-9)
    .map((r) => ({
      start: Math.max(0, r.start - o.padSec),
      end: Math.min(total, r.end + o.padSec),
    }));
}
