/** A caption or transcript cue: seconds + plain text. */
export type Cue = { start: number; end: number; text: string };

/** Seconds a copied transcript's last cue lasts (YouTube gives no end time). */
export const LAST_CUE_SEC = 5;

/**
 * Converts `m:ss`, `mm:ss` or `h:mm:ss` to seconds; `null` when it isn't a clock time.
 * @example parseClock('1:02:03') // 3723
 */
export function parseClock(s: string): number | null {
  const m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(s);
  if (!m) return null;
  const [h, min, sec] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])];
  if (sec > 59 || (m[1] !== undefined && min > 59)) return null;
  return h * 3600 + min * 60 + sec;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  '#39': "'",
};

/**
 * Plain text from caption markup: tags and inline timestamps out, entities decoded,
 * non-speech tags like `[Music]` out, whitespace collapsed. Output is still untrusted text.
 * @example cleanCaptionText('<i>Hi</i> &amp; [Music] bye') // 'Hi & bye'
 */
export function cleanCaptionText(s: string): string {
  return s
    .replace(/<[^<>\n]{0,200}>/g, '')
    .replace(/\{\\[^{}\n]{0,50}\}/g, '')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_, e: string) => ENTITIES[e] ?? '')
    .replace(/(^|\s)\[\p{L}[\p{L} ]{1,28}\](?=\s|$)/gu, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Sets each cue's end to the next cue's start (last: + LAST_CUE_SEC). */
export function endAtNextStart(starts: { start: number; text: string }[]): Cue[] {
  return starts.map((c, i) => ({
    start: c.start,
    end: starts[i + 1]?.start ?? c.start + LAST_CUE_SEC,
    text: c.text,
  }));
}
