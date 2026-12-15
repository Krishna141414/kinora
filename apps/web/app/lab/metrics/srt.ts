// SubRip reader for the reference transcript (long-algo.srt) used in WER checks.
export type Cue = { start: number; end: number; text: string };

const toSec = (t: string) => {
  const [h, m, rest] = t.split(':');
  const [s, ms] = rest!.split(/[,.]/);
  return +h! * 3600 + +m! * 60 + +s! + +ms! / 1000;
};

export function parseSrt(text: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of text.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.trim().split('\n');
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const [a, b] = lines[i]!.split('-->').map((s) => s.trim());
    cues.push({
      start: toSec(a!),
      end: toSec(b!),
      text: lines
        .slice(i + 1)
        .join(' ')
        .trim(),
    });
  }
  return cues;
}

/** Text of the cues that overlap [fromSec, toSec), skipping empty cues. */
export function textBetween(cues: Cue[], fromSec: number, toSec: number): string {
  return cues
    .filter((c) => c.end > fromSec && c.start < toSec && c.text)
    .map((c) => c.text)
    .join(' ');
}
