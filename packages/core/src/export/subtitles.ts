import type { TimedText } from './txt';

/** `hh:mm:ss<sep>mmm`, rounded to the millisecond on the integer, so it never prints `,1000`. */
function stamp(sec: number, sep: ',' | '.'): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3_600_000))}:${p(Math.floor(ms / 60_000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`;
}

/** One line, and no `-->` (forbidden in cue text; would read as a timing line). */
const cueText = (text: string) => text.replace(/\s+/g, ' ').trim().replaceAll('-->', '->');

/** VTT cue text must escape `&` and `<` (WebVTT §4.2.2); `>` too, for `-->`-free safety. */
const vttText = (text: string) =>
  cueText(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function cues(segments: readonly TimedText[], sep: ',' | '.', clean: (t: string) => string) {
  return segments
    .map((s) => ({ ...s, text: clean(s.text) }))
    .filter((s) => s.text)
    .map((s) => `${stamp(s.start, sep)} --> ${stamp(Math.max(s.end, s.start), sep)}\n${s.text}\n`);
}

/** @example toSrt([{ start: 1, end: 2, text: 'Hi' }]) // '1\n00:00:01,000 --> 00:00:02,000\nHi\n' */
export function toSrt(segments: readonly TimedText[]): string {
  return cues(segments, ',', cueText)
    .map((c, i) => `${i + 1}\n${c}`)
    .join('\n');
}

/** @example toVtt([{ start: 1, end: 2, text: 'Hi' }]) // 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHi\n' */
export function toVtt(segments: readonly TimedText[]): string {
  return ['WEBVTT\n', ...cues(segments, '.', vttText)].join('\n');
}
