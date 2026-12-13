// Spike D: prototype of windows → moments → depth labels (ARCHITECTURE §7.3–7.5).
// shortcut: no topic segments yet (spans may extend across a topic change); Phase 2 adds them.

export type Scored = { start: number; end: number; score: number; text: string; screen?: boolean };
export type Depth = 'EXPLAINED' | 'EXAMPLE' | 'SHOWN' | 'MENTIONED';
export type Moment = {
  start: number;
  end: number;
  jumpAt: number;
  depth: Depth;
  score: number;
  features: Record<string, number>;
};

const TEACH =
  /\b(matlab|yaani|samjho|samajhte hain|dekho|basically|for example|let's understand|iska use|kyun|why|how|suppose|maan lo|jaise ki|simple words mein)\b|\?/gi;
const EXAMPLE = /\b(example|maan lo|suppose|for instance|let's say)\b/gi;
const BONUS: Record<Depth, number> = { EXPLAINED: 0.3, EXAMPLE: 0.2, SHOWN: 0.1, MENTIONED: 0 };
export const MOMENT_DEFAULTS = { floor: 0.3, rel: 0.6, extendRel: 0.4, gapSec: 20, capSec: 720 };

export function findMoments(windows: Scored[], o = MOMENT_DEFAULTS): Moment[] {
  if (!windows.length) return [];
  const best = Math.max(...windows.map((w) => w.score));
  const thr = Math.max(o.floor, o.rel * best);
  const ext = Math.max(o.floor, o.extendRel * best);
  const isHit = (i: number) => windows[i]!.score >= thr;

  // 1–2. Hits, merged when they overlap or are ≤ gapSec apart → index ranges.
  const ranges: [number, number][] = [];
  windows.forEach((w, i) => {
    if (!isHit(i)) return;
    const last = ranges.at(-1);
    if (last && w.start - windows[last[1]]!.end <= o.gapSec) last[1] = i;
    else ranges.push([i, i]);
  });

  const moments = ranges.map(([a, b]) => {
    // 3. Extend while neighbours stay similar, up to the cap.
    const dur = () => windows[b]!.end - windows[a]!.start;
    while (a > 0 && windows[a - 1]!.score >= ext && dur() < o.capSec) a--;
    while (b < windows.length - 1 && windows[b + 1]!.score >= ext && dur() < o.capSec) b++;
    const span = windows.slice(a, b + 1);
    // Cue counts over non-overlapping windows only, so 50% overlap doesn't double them.
    let lastEnd = -Infinity;
    const text = span
      .filter((w) => (w.start >= lastEnd ? ((lastEnd = w.end), true) : false))
      .map((w) => w.text)
      .join(' ');
    const peakW = span.reduce((p, w) => (w.score > p.score ? w : p));
    const duration = dur();
    const f = {
      duration,
      coverage: span.filter((w) => w.score >= thr).length / span.length,
      peak: peakW.score,
      mean: span.reduce((s, w) => s + w.score, 0) / span.length,
      teachPerMin: (text.match(TEACH)?.length ?? 0) / (duration / 60),
      exampleCues: text.match(EXAMPLE)?.length ?? 0,
      screenBacking: span.some((w) => w.screen && w.score >= thr) ? 1 : 0,
      speechMatch: span.some((w) => !w.screen && w.score >= thr) ? 1 : 0,
    };
    const depth: Depth = !f.speechMatch
      ? 'SHOWN'
      : f.duration >= 45 && (f.teachPerMin >= 1 || f.screenBacking) && f.coverage >= 0.5
        ? 'EXPLAINED'
        : f.exampleCues >= 1 && f.duration >= 20
          ? 'EXAMPLE'
          : 'MENTIONED';
    const score =
      f.peak +
      0.15 * Math.log1p(f.duration / 60) +
      0.3 * f.coverage +
      0.1 * Math.min(f.teachPerMin, 3) +
      0.2 * f.screenBacking +
      BONUS[depth];
    // 4. Jump 2 s before the best-matching window.
    const jumpAt = Math.max(0, peakW.start - 2);
    return { start: span[0]!.start, end: span.at(-1)!.end, jumpAt, depth, score, features: f };
  });

  // 5. Dedupe spans overlapping > 50% of the shorter one, keep the stronger; best first.
  const kept: Moment[] = [];
  for (const m of moments.sort((x, y) => y.score - x.score)) {
    const clash = kept.some(
      (k) =>
        Math.min(k.end, m.end) - Math.max(k.start, m.start) >
        0.5 * Math.min(k.end - k.start, m.end - m.start),
    );
    if (!clash) kept.push(m);
  }
  return kept.slice(0, 20);
}
