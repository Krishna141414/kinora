import { describe, expect, it } from 'vitest';
import { parseSrt, parseVtt } from '../parse/index';
import type { Moment, Segment } from '../types/index';
import { escapeMarkdown, toRevisionMarkdown, toSrt, toTxt, toVtt } from './index';

const seg = (start: number, end: number, text: string) =>
  ({ start, end, text }) as Pick<Segment, 'start' | 'end' | 'text'>;

const SEGS = [
  seg(0, 3.5, 'Welcome to the DBMS course.'),
  seg(3.5, 9.25, 'आज हम normalization पढ़ेंगे'),
  seg(3725.125, 3730, 'one hour, two minutes in'),
];

describe('toTxt', () => {
  it('writes [mm:ss] lines and h:mm:ss past an hour', () => {
    expect(toTxt(SEGS)).toBe(
      '[00:00] Welcome to the DBMS course.\n' +
        '[00:03] आज हम normalization पढ़ेंगे\n' +
        '[1:02:05] one hour, two minutes in\n',
    );
  });
  it('keeps one line per segment when caption text has newlines', () => {
    expect(toTxt([seg(1, 2, 'line one\n\nline two')])).toBe('[00:01] line one line two\n');
  });
});

describe('toSrt / toVtt', () => {
  it('SRT is 1-based with hh:mm:ss,mmm and round-trips through parseSrt', () => {
    const srt = toSrt(SEGS);
    expect(
      srt.startsWith('1\n00:00:00,000 --> 00:00:03,500\nWelcome to the DBMS course.\n\n2\n'),
    ).toBe(true);
    expect(srt).toContain('3\n01:02:05,125 --> 01:02:10,000\n');
    const back = parseSrt(srt);
    expect(back.ok && back.value).toEqual(
      SEGS.map(({ start, end, text }) => ({ start, end, text })),
    );
  });
  it('VTT starts with WEBVTT, uses hh:mm:ss.mmm and round-trips through parseVtt', () => {
    const vtt = toVtt(SEGS);
    expect(vtt.startsWith('WEBVTT\n\n00:00:00.000 --> 00:00:03.500\nWelcome')).toBe(true);
    const back = parseVtt(vtt);
    expect(back.ok && back.value).toEqual(
      SEGS.map(({ start, end, text }) => ({ start, end, text })),
    );
  });
  it('hostile caption text cannot break the cue structure', () => {
    const evil = [seg(0, 1, 'a\n\n2\n00:00:05,000 --> 00:00:06,000\nfake'), seg(1, 2, 'b --> c')];
    for (const [out, parse] of [
      [toSrt(evil), parseSrt],
      [toVtt(evil), parseVtt],
    ] as const) {
      const back = parse(out);
      expect(back.ok && back.value.map((c) => c.start)).toEqual([0, 1]);
    }
  });
  it('rounds milliseconds without producing 1000', () => {
    expect(toSrt([seg(59.9996, 60, 'x')])).toContain('00:01:00,000 --> 00:01:00,000');
  });
});

describe('escapeMarkdown', () => {
  it('escapes every Markdown control character in user or caption text', () => {
    expect(escapeMarkdown('*a* _b_ [c](d) #e >f `g` |h| <i> \\j ~k! &amp; 1.')).toBe(
      '\\*a\\* \\_b\\_ \\[c\\]\\(d\\) \\#e \\>f \\`g\\` \\|h\\| \\<i\\> \\\\j \\~k\\! \\&amp; 1.',
    );
  });
  it('folds newlines so caption text can never start a Markdown line', () => {
    expect(escapeMarkdown('a\n\n# b\n- c')).toBe('a \\# b - c');
  });
});

const moment = (o: Partial<Moment>): Moment =>
  ({
    id: 'm1',
    start: 754,
    end: 800,
    jumpAt: 754.6,
    depth: 'EXPLAINED',
    confidence: 0.8,
    tags: ['said'],
    score: 1,
    queryCoverage: 1,
    preview: { text: 'yeh normalization ka *main* step hai', highlights: [[4, 17]] },
    ...o,
  }) as Moment;

describe('toRevisionMarkdown', () => {
  it('lists topic, each moment time + depth + highlighted text, with youtu.be links', () => {
    const md = toRevisionMarkdown({
      title: 'DBMS #4 [full]',
      query: 'normalization',
      moments: [moment({}), moment({ depth: null, start: 3725, jumpAt: 3725 })],
      youtubeId: 'dQw4w9WgXcQ',
    });
    expect(md).toContain('# DBMS \\#4 \\[full\\]');
    expect(md).toContain('normalization');
    expect(md).toContain('[12:34](https://youtu.be/dQw4w9WgXcQ?t=754) · EXPLAINED');
    expect(md).toContain('yeh **normalization** ka \\*main\\* step hai');
    expect(md).toContain('[1:02:05](https://youtu.be/dQw4w9WgXcQ?t=3725)');
    expect(md).not.toContain('null');
  });
  it('plain times when there is no valid YouTube id', () => {
    for (const youtubeId of [undefined, 'bad id) [x](javascript:alert(1)']) {
      const md = toRevisionMarkdown({
        title: 't',
        query: 'q',
        moments: [moment({})],
        ...(youtubeId ? { youtubeId } : {}),
      });
      expect(md).not.toContain('](');
      expect(md).toContain('12:34 · EXPLAINED');
    }
  });
  it('says so when there are no moments', () => {
    expect(toRevisionMarkdown({ title: 't', query: 'q', moments: [] })).toContain('No moments');
  });
});
