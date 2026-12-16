import type { Depth } from '../types/rows';
import type { MomentConfig } from './config';

/** What the depth rules look at (ARCHITECTURE §7.4 + Spike D). */
export type SpanFeatures = {
  /** Seconds from the first to the last line with a query word (window extent if none). One
   * 10 s line touches three 50 %-overlapping 25 s windows, so the window extent overstates it. */
  evidenceSec: number;
  /** Share of the span's windows that are hits. */
  hitShare: number;
  peak: number;
  /** Mean z-score of the span's window scores within the whole lecture. */
  meanZ: number;
  /** Longest run of consecutive hit windows. */
  longestRun: number;
  queryCoverage: number;
  teachPerMin: number;
  exampleCues: number;
  hasCodeFrame: boolean;
  screenBacking: boolean;
  speechMatch: boolean;
};

const margin = (v: number, thr: number) => Math.min(1, Math.abs(v - thr) / (thr || 1));
const allMet = (conds: [number, number][]) => conds.every(([v, t]) => v >= t);
const conf = (conds: [number, number][]) => Math.min(...conds.map(([v, t]) => margin(v, t)));

/**
 * Depth label + confidence for one span, by the configured method (improved or fallback).
 * @example labelDepth(features, MOMENT_CONFIG) // { depth: 'EXPLAINED', confidence: 0.4 }
 */
export function labelDepth(f: SpanFeatures, c: MomentConfig): { depth: Depth; confidence: number } {
  if (!f.speechMatch) return { depth: 'SHOWN', confidence: 1 };

  const exampleConds: [number, number][] = [
    [
      f.hasCodeFrame ? Math.max(f.exampleCues, c.example.minCues) : f.exampleCues,
      c.example.minCues,
    ],
    [f.evidenceSec, c.example.minSec],
  ];
  if (allMet(exampleConds)) return { depth: 'EXAMPLE', confidence: conf(exampleConds) };

  const explained: [number, number][] =
    c.depthMethod === 'improved'
      ? [
          [f.evidenceSec, c.improved.minSec],
          [f.queryCoverage, c.improved.minCoverage],
          [f.meanZ, c.improved.minMeanZ],
          [
            f.screenBacking ? Math.max(f.teachPerMin, c.improved.minTeachPerMin) : f.teachPerMin,
            c.improved.minTeachPerMin,
          ],
        ]
      : [
          [f.evidenceSec, c.fallback.minSec],
          [f.queryCoverage, c.fallback.minCoverage],
          [f.longestRun, c.fallback.minRun],
        ];
  if (allMet(explained)) return { depth: 'EXPLAINED', confidence: conf(explained) };
  // MENTIONED: as sure as the clearest EXPLAINED condition it fails.
  const failed = explained.filter(([v, t]) => v < t);
  return { depth: 'MENTIONED', confidence: Math.max(...failed.map(([v, t]) => margin(v, t))) };
}
