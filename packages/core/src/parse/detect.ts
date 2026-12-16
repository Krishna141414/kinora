import { ok, type Result } from '../types/result';
import { parseSrt, parseVtt } from './subtitles';
import type { Cue } from './time';
import { parseYouTubeCopy, type Chapter } from './youtube-copy';

/**
 * Parses whatever the user pasted or dropped: `.vtt`, `.srt` or a YouTube transcript copy.
 * @example parseTranscript(pastedText)
 */
export function parseTranscript(input: string): Result<{ cues: Cue[]; chapters: Chapter[] }> {
  const text = input.replace(/^﻿/, '');
  const asCues = (r: Result<Cue[]>) => (r.ok ? ok({ cues: r.value, chapters: [] }) : r);
  if (/^WEBVTT/.test(text)) return asCues(parseVtt(text));
  if (text.includes('-->')) return asCues(parseSrt(text));
  return parseYouTubeCopy(text);
}
