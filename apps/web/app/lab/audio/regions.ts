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

/**
 * Joins neighbouring regions into windows of at most maxSec. A region longer than maxSec stays
 * whole: the ASR pipeline chunks it with stride and merges the seams itself. Cutting it here
 * (Spike B, 2026-12-14) left duplicated, garbled words at every cut.
 */
export function joinRegions(regions: Region[], maxSec: number): Region[] {
  const out: Region[] = [];
  for (const r of regions) {
    const last = out.at(-1);
    if (last && r.end - last.start <= maxSec) last.end = r.end;
    else out.push({ ...r });
  }
  return out;
}

/** Back-to-back pieces of at most maxSec (for silence, where no words cross a cut). */
export function splitRegion(r: Region, maxSec: number): Region[] {
  const out: Region[] = [];
  for (let s = r.start; s < r.end; s += maxSec)
    out.push({ start: s, end: Math.min(r.end, s + maxSec) });
  return out;
}

/** The non-speech stretches of [0, totalSec] at least minSec long. */
export function silenceGaps(regions: Region[], totalSec: number, minSec: number): Region[] {
  const edges = [0, ...regions.flatMap((r) => [r.start, r.end]), totalSec];
  const gaps: Region[] = [];
  for (let i = 0; i < edges.length; i += 2)
    if (edges[i + 1]! - edges[i]! >= minSec) gaps.push({ start: edges[i]!, end: edges[i + 1]! });
  return gaps;
}
