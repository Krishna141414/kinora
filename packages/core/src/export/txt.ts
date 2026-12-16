import type { Segment } from '../types/index';
import { oneLine } from './escape';

export type TimedText = Pick<Segment, 'start' | 'end' | 'text'>;

const pad = (n: number) => String(n).padStart(2, '0');

/** `mm:ss`, or `h:mm:ss` from one hour on (whole seconds, floored). */
export function shortClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const mmss = `${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  return h ? `${h}:${mmss}` : mmss;
}

/** @example toTxt([{ start: 3, end: 5, text: 'Hi' }]) // '[00:03] Hi\n' */
export function toTxt(segments: readonly TimedText[]): string {
  return segments
    .map((s) => [s.start, oneLine(s.text)] as const)
    .filter(([, text]) => text)
    .map(([start, text]) => `[${shortClock(start)}] ${text}\n`)
    .join('');
}
