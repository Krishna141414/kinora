import { z } from 'zod';
import { err, ok, type Result } from '../types/result';
import { cleanCaptionText, endAtNextStart, parseClock, type Cue } from './time';

const ms = z.number().finite().nonnegative();
const Json3Schema = z.object({
  events: z
    .array(
      z.object({
        tStartMs: ms,
        dDurationMs: ms.optional(),
        aAppend: z.number().optional(),
        segs: z
          .array(z.object({ utf8: z.string().max(10_000), tOffsetMs: ms.optional() }))
          .optional(),
      }),
    )
    .max(200_000),
});

const firstIndex = (e: z.ZodError) => {
  const i = e.issues[0]?.path[1];
  return typeof i === 'number' ? { at: i } : {};
};

/**
 * Reads a YouTube json3 caption track (what the player itself loads). Auto tracks (word
 * pieces with `tOffsetMs`) roll: a cue may repeat the previous one, or start with it and add
 * words; only the new words are kept, and each cue ends where the next starts.
 * @example parseJson3({ events: [{ tStartMs: 0, dDurationMs: 2000, segs: [{ utf8: 'Hi' }] }] })
 */
export function parseJson3(data: unknown): Result<{ cues: Cue[]; isAuto: boolean }> {
  const parsed = Json3Schema.safeParse(data);
  if (!parsed.success)
    return err(
      'E_YT_CAPTIONS_READ',
      'The caption data had an unexpected shape.',
      firstIndex(parsed.error),
    );
  const events = parsed.data.events;
  const isAuto = events.some((e) => e.segs?.some((s) => s.tOffsetMs !== undefined));

  const raw: { start: number; end: number; text: string }[] = [];
  for (const e of events) {
    if (e.aAppend || !e.segs) continue;
    const text = cleanCaptionText(e.segs.map((s) => s.utf8).join(''));
    if (!text) continue;
    const start = e.tStartMs / 1000;
    const end = e.dDurationMs === undefined ? start : start + e.dDurationMs / 1000;
    const prev = raw.at(-1);
    if (isAuto && prev && text === prev.text) continue;
    raw.push({ start, end, text });
  }
  const cues: Cue[] = raw.map((c, i) => {
    const prevText = raw[i - 1]?.text;
    const text =
      isAuto && prevText && c.text.startsWith(prevText + ' ')
        ? c.text.slice(prevText.length + 1)
        : c.text;
    const next = raw[i + 1]?.start;
    const end = isAuto && next !== undefined ? next : Math.max(c.end, c.start);
    return { start: c.start, end, text };
  });
  if (!cues.length) return err('E_YT_NO_CAPTIONS', 'This caption track has no text.');
  return ok({ cues, isAuto });
}

const PanelRowsSchema = z
  .array(z.object({ time: z.string().max(12), text: z.string().max(10_000) }))
  .max(200_000);

/**
 * Reads rows from YouTube's transcript panel (`{ time: '1:23', text }`), as the content script
 * collects them. Empty rows are skipped; each cue ends at the next row's time.
 * @example parsePanelRows([{ time: '0:05', text: 'hi' }]).value // [{ start: 5, end: 10, text: 'hi' }]
 */
export function parsePanelRows(rows: unknown): Result<Cue[]> {
  const parsed = PanelRowsSchema.safeParse(rows);
  if (!parsed.success)
    return err(
      'E_YT_CAPTIONS_READ',
      'The transcript rows had an unexpected shape.',
      firstIndex(parsed.error),
    );
  const starts: { start: number; text: string }[] = [];
  for (const [i, row] of parsed.data.entries()) {
    const start = parseClock(row.time.trim());
    if (start === null)
      return err('E_YT_CAPTIONS_READ', `Transcript row ${i} has no valid time.`, { at: i });
    const text = cleanCaptionText(row.text);
    if (text) starts.push({ start, text });
  }
  if (!starts.length) return err('E_YT_NO_CAPTIONS', 'The transcript panel was empty.');
  return ok(endAtNextStart(starts));
}
