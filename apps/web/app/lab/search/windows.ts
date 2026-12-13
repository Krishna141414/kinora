// Spike D: overlapping search windows over speech + screen segments (ARCHITECTURE §5.7).

type Seg = { start: number; end: number; text: string };

/** Fixed-length windows stepping by size × (1 − overlap); the last one reaches the end. */
export function buildWindows(segments: Seg[], sizeSec = 25, overlap = 0.5) {
  const total = Math.max(0, ...segments.map((s) => s.end));
  const windows: { start: number; end: number; text: string; segmentIdx: number[] }[] = [];
  for (let start = 0; segments.length; start += sizeSec * (1 - overlap)) {
    const end = Math.min(start + sizeSec, total);
    const segmentIdx = segments.flatMap((s, i) => (s.start < end && s.end > start ? [i] : []));
    windows.push({
      start,
      end,
      text: segmentIdx.map((i) => segments[i]!.text).join(' '),
      segmentIdx,
    });
    if (end >= total) break;
  }
  return windows;
}
