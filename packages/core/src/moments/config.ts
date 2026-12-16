/**
 * Every moments threshold and weight in one place (ARCHITECTURE §7.3–7.5). Initial values from
 * Spike D; Phase 3 tunes them on the labelled set and logs the final ones in DECISIONS.
 *
 * Confidence of a depth label = the smallest margin of the conditions that decided it, each
 * |value − threshold| ÷ threshold, clamped to [0, 1]. Below `labelCutoff` → `depth: null`.
 */
export const MOMENT_CONFIG = {
  /** A hit: score ≥ max(floor, rel × best). */
  floor: 0.3,
  rel: 0.6,
  /** Extend while neighbours score ≥ max(floor, extendRel × best), inside the topic segment. */
  extendRel: 0.4,
  /** Merge hits ≤ this far apart. */
  gapSec: 20,
  capSec: 720,
  jumpLeadSec: 2,
  dedupeOverlap: 0.5,
  maxMoments: 20,
  /** Picture hit → a ±5 s pseudo-window scoring 0.6 + 0.1 per z above the picture threshold. */
  pictureHalfSec: 5,
  /** Which depth method ships is Krishna's call from the Phase 3 numbers (DECISIONS 2026-12-15). */
  depthMethod: 'improved' as 'improved' | 'fallback',
  /** 0 = show every label until Phase 3 sets a cut-off. */
  labelCutoff: 0,
  /** EXAMPLE (both methods): ≥ this many example cues (or a code frame with the term), ≥ 20 s. */
  example: { minCues: 2, minSec: 20 },
  improved: { minSec: 45, minCoverage: 0.67, minMeanZ: 1, minTeachPerMin: 1 },
  fallback: { minSec: 60, minCoverage: 0.67, minRun: 3 },
  sortWeights: { peak: 1, duration: 0.15, hitShare: 0.3, coverage: 0.3, teach: 0.1, screen: 0.2 },
  depthBonus: { EXPLAINED: 0.3, EXAMPLE: 0.2, SHOWN: 0.1, MENTIONED: 0 },
};
export type MomentConfig = typeof MOMENT_CONFIG;
