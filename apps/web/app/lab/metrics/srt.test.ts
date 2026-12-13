import { describe, expect, it } from 'vitest';
import { parseSrt, textBetween } from './srt';

// Same layout as long-algo.srt (CRLF or LF, blank line between cues); made-up text.
const fixture = [
  '1',
  '00:00:00,000 --> 00:00:00,050',
  '',
  '2',
  '00:00:00,050 --> 00:00:01,770',
  'Welcome to the',
  'first lecture.',
  '',
  '3',
  '00:00:01,770 --> 00:00:04,010',
  'Today we talk about',
  'algorithms.',
  '',
  '4',
  '00:01:05,500 --> 00:01:07,000',
  'Later part.',
].join('\r\n');

describe('parseSrt', () => {
  it('reads cue times in seconds and joins multi-line text with a space', () => {
    const cues = parseSrt(fixture);
    expect(cues).toHaveLength(4);
    expect(cues.slice(0, 3).map((c) => c.start)).toEqual([0, 0.05, 1.77]);
    expect(cues[1]).toEqual({ start: 0.05, end: 1.77, text: 'Welcome to the first lecture.' });
    expect(cues[3]!.start).toBe(65.5);
  });
});

describe('textBetween', () => {
  it('joins the text of cues overlapping the range', () => {
    expect(textBetween(parseSrt(fixture), 0, 2)).toBe(
      'Welcome to the first lecture. Today we talk about algorithms.',
    );
  });
});
