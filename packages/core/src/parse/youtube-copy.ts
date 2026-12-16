import { err, ok, type Result } from '../types/result';
import { cleanCaptionText, endAtNextStart, parseClock, type Cue } from './time';

/** Pasted/caption text limit (SECURITY §5.3a: ≤ 5 MB per track). Counted in characters. */
export const MAX_TRANSCRIPT_CHARS = 5 * 1024 * 1024;

export type Chapter = { t: number; title: string };

const CLOCK_ONLY = /^\d{1,2}(?::\d{1,2}){1,2}$/;
const CLOCK_LEAD = /^(\d{1,2}(?::\d{1,2}){1,2})\s+(\S.*)$/;
// The newer transcript panel copies an accessibility line under each time: "1 minute, 2 seconds".
const SPOKEN = /^\d+ (?:hours?|minutes?|seconds?)(?:, \d+ (?:hours?|minutes?|seconds?))*$/;

/**
 * Parses text copied from YouTube's "Show transcript" panel (timestamp + text lines,
 * same-line timestamps, `h:mm:ss`/`mm:ss`/`m:ss`, chapter headings, blank lines).
 * An untimed line merges into the previous cue unless it is a chapter heading: preceded by a
 * blank line (or the start) and followed by a timestamp.
 * @example parseYouTubeCopy('0:00\nhello\n0:04\nworld').value.cues[1] // { start: 4, end: 9, text: 'world' }
 */
export function parseYouTubeCopy(text: string): Result<{ cues: Cue[]; chapters: Chapter[] }> {
  if (text.length > MAX_TRANSCRIPT_CHARS)
    return err('E_TRANSCRIPT_PARSE', 'This transcript is longer than 5 MB.');
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const starts: { start: number; parts: string[] }[] = [];
  const chapters: Chapter[] = [];
  let pendingChapter: string | null = null;
  // One copy has one format: with times on their own lines, "10:30 tak break" is speech.
  const timesOnOwnLine = lines.some((l) => CLOCK_ONLY.test(l));

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line || SPOKEN.test(line)) continue;
    const lead = timesOnOwnLine ? null : CLOCK_LEAD.exec(line);
    const clock = CLOCK_ONLY.test(line) ? line : lead?.[1];
    if (clock !== undefined) {
      const t = parseClock(clock);
      if (t === null)
        return err('E_TRANSCRIPT_PARSE', `Line ${i + 1} has a time that doesn't exist.`, {
          at: i + 1,
        });
      if (pendingChapter !== null) chapters.push({ t, title: pendingChapter });
      pendingChapter = null;
      starts.push({ start: t, parts: lead ? [lead[2]!] : [] });
      continue;
    }
    const prevBlank = i === 0 || lines[i - 1] === '';
    const next = lines.slice(i + 1, i + 3).find((l) => l !== '');
    if (prevBlank && next !== undefined && CLOCK_ONLY.test(next))
      pendingChapter = cleanCaptionText(line);
    else starts.at(-1)?.parts.push(line);
  }
  const cues = endAtNextStart(
    starts.map((s) => ({ start: s.start, text: cleanCaptionText(s.parts.join(' ')) })),
  ).filter((c) => c.text);
  if (!cues.length)
    return err('E_TRANSCRIPT_PARSE', 'No timestamps found. Copy the transcript with its times.', {
      at: 1,
    });
  return ok({ cues, chapters });
}
