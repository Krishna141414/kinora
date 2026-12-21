// Listen mode: map what was heard (wall-clock) onto video time (moves to packages/ml in Phase 3).

/** The content script's player state, sent every 250 ms. */
export type Stamp = { t: number; videoTime: number; rate: number; paused: boolean; isAd: boolean };
/** A heard stretch in video seconds. */
export type Heard = { start: number; end: number; text: string };

/** Video time at `wallMs`, from the last stamp before it; null if paused, in an ad, or no stamp yet. */
export function toVideoTime(wallMs: number, stamps: readonly Stamp[]): number | null {
  let last: Stamp | undefined;
  for (const st of stamps) if (st.t <= wallMs) last = st;
  if (!last || last.paused || last.isAd) return null;
  return last.videoTime + ((wallMs - last.t) / 1000) * last.rate;
}

/** Inserts `next`, dropping any stretch it overlaps (heard again after a seek back), sorted by start. */
export function mergeHeard(heard: readonly Heard[], next: Heard): Heard[] {
  return [...heard.filter((h) => h.end <= next.start || h.start >= next.end), next].sort((a, b) => a.start - b.start);
}
