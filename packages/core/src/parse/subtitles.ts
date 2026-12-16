import { err, ok, type Result } from '../types/result';
import { cleanCaptionText, type Cue } from './time';
import { MAX_TRANSCRIPT_CHARS } from './youtube-copy';

const STAMP = /^(?:(\d{1,3}):)?(\d{2}):(\d{2})[,.](\d{3})$/;
const toSec = (s: string): number | null => {
  const m = STAMP.exec(s.trim());
  if (!m || Number(m[2]) > 59 || Number(m[3]) > 59) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
};

/** Shared reader: blocks separated by blank lines, one `a --> b [settings]` line per cue. */
function readCues(text: string, firstLine: number): Result<Cue[]> {
  const lines = text.split(/\r?\n/);
  const cues: Cue[] = [];
  let i = firstLine;
  while (i < lines.length) {
    while (i < lines.length && !lines[i]!.trim()) i++;
    const blockStart = i;
    while (i < lines.length && lines[i]!.trim()) i++;
    const block = lines.slice(blockStart, i);
    if (/^(NOTE|STYLE|REGION)\b/.test(block[0] ?? '')) continue;
    const t = block.findIndex((l) => l.includes('-->'));
    if (t < 0) continue;
    const [a = '', rest = ''] = block[t]!.split('-->');
    const start = toSec(a);
    const end = toSec(rest.trim().split(/\s+/)[0] ?? '');
    const at = blockStart + t + 1;
    if (start === null || end === null || end < start)
      return err('E_TRANSCRIPT_PARSE', `Line ${at} has a broken time.`, { at });
    const body = cleanCaptionText(block.slice(t + 1).join(' '));
    if (body) cues.push({ start, end, text: body });
  }
  if (!cues.length) return err('E_TRANSCRIPT_PARSE', 'No subtitle cues found.', { at: 1 });
  return ok(cues);
}

const tooLong = () => err('E_TRANSCRIPT_PARSE', 'This transcript is longer than 5 MB.');

/** @example parseSrt('1\n00:00:01,000 --> 00:00:02,000\nHi').value // [{ start: 1, end: 2, text: 'Hi' }] */
export function parseSrt(text: string): Result<Cue[]> {
  return text.length > MAX_TRANSCRIPT_CHARS ? tooLong() : readCues(text, 0);
}

/** @example parseVtt('WEBVTT\n\n00:01.000 --> 00:02.000\nHi').value // [{ start: 1, end: 2, text: 'Hi' }] */
export function parseVtt(text: string): Result<Cue[]> {
  if (text.length > MAX_TRANSCRIPT_CHARS) return tooLong();
  if (!/^﻿?WEBVTT(?:[ \t].*)?$/m.test(text.split(/\r?\n/, 1)[0] ?? ''))
    return err('E_TRANSCRIPT_PARSE', 'A .vtt file must start with WEBVTT.', { at: 1 });
  return readCues(text, 1);
}
