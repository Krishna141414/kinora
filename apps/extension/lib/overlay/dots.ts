// Moment dots on YouTube's progress bar (moves to the real overlay in Phase 8).

/** Each start as a 0–1 fraction of the duration, clamped; nothing when the duration is unusable. */
export function dotLefts(starts: number[], durationSec: number): number[] {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return [];
  return starts.map((s) => Math.min(1, Math.max(0, s / durationSec)));
}

/** True only for two equal, present video ids (a null id is never "the same video"). */
export function sameVideo(a: string | null, b: string | null): boolean {
  return a !== null && a === b;
}
