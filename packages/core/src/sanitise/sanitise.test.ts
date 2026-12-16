import { describe, expect, it } from 'vitest';
import { safeFilename, sanitiseReport, scrubText } from './index';

const base = {
  surface: 'extension',
  version: '1.0.0',
  page: 'Extension side panel',
  browser: 'Chrome 143',
  os: 'Windows 11',
  tier: 'fast',
  webgpu: true,
} as const;

describe('scrubText', () => {
  it.each([
    ['opened C:\\Users\\Krishna\\Videos\\dbms.mp4 and it froze', 'opened [path] and it froze'],
    ['file at /home/k/lectures/joins.mkv broke', 'file at [path] broke'],
    ['see ~/Downloads/x', 'see [path]'],
    ['went to https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10 then', 'went to [link] then'],
    ['www.example.com/a?b=c is down', '[link] is down'],
    ['the video v=dQw4w9WgXcQ failed', 'the video [video] failed'],
    ['youtu.be/dQw4w9WgXcQ failed', '[link] failed'],
    ['id dQw4w9WgXcQ did not load', 'id [video] did not load'],
    ['searched "paise bachane wala" and got nothing', 'searched [quote] and got nothing'],
    ['typed “normalization” then ‘joins’', 'typed [quote] then [quote]'],
    ["it didn't work, it's broken", "it didn't work, it's broken"],
    ['typed `SELECT *` there', 'typed [quote] there'],
    ['my file DBMS Lecture 4.mp4 failed', 'my file DBMS Lecture [file] failed'],
    ['loaded notes.srt and slides.pdf', 'loaded [file] and [file]'],
    ['mail me at krishna.k+bugs@example.co.in', 'mail me at [email]'],
    ['and/or 1/2 of the time', 'and/or 1/2 of the time'],
    ['E_OUT_OF_MEMORY after 40 minutes', 'E_OUT_OF_MEMORY after 40 minutes'],
    ['a\u0000b\u202Ec', 'abc'],
  ])('%s', (input, expected) => {
    expect(scrubText(input, 500)).toBe(expected);
  });
  it('keeps line breaks for steps and caps the length', () => {
    expect(scrubText('1. open\n2. search', 500)).toBe('1. open\n2. search');
    expect(scrubText('x'.repeat(600), 500)).toHaveLength(500);
  });
});

describe('sanitiseReport', () => {
  it('fills every issue-form field with form option labels', () => {
    expect(sanitiseReport({ ...base, errorCode: 'E_YT_NO_CAPTIONS', what: 'Panel blank' })).toEqual(
      {
        surface: 'Chrome extension',
        version: '1.0.0',
        page: 'Extension side panel',
        browser: 'Chrome 143',
        os: 'Windows 11',
        tier: 'Basic (Fast mode)',
        webgpu: 'Available',
        error: 'E_YT_NO_CAPTIONS',
        what: 'Panel blank',
        steps: '',
        expected: '',
      },
    );
  });
  it('drops unknown error codes, odd versions and pages not in the form', () => {
    const r = sanitiseReport({
      ...base,
      version: '1.0.0 C:\\x',
      page: '/app/lecture?id=secret',
      errorCode: 'E_MADE_UP',
      webgpu: undefined,
      tier: undefined,
    });
    expect(r).toMatchObject({
      version: '',
      page: 'Other',
      error: '',
      webgpu: "Don't know",
      tier: "Don't know",
    });
  });
  it('scrubs free text and caps short fields at 200 and long fields at 500', () => {
    const r = sanitiseReport({
      ...base,
      browser: 'Chrome '.repeat(50),
      what: `"${'secret '.repeat(10)}" at https://x.y/z ${'a'.repeat(600)}`,
    });
    expect(r.browser.length).toBeLessThanOrEqual(200);
    expect(r.what.length).toBeLessThanOrEqual(500);
    expect(r.what).not.toMatch(/secret|https/);
  });
});

describe('safeFilename', () => {
  it('prefixes reserved Windows names', () => {
    expect(safeFilename('CON', 'txt')).toBe('_CON.txt');
    expect(safeFilename('lpt1', 'srt')).toBe('_lpt1.srt');
    expect(safeFilename('aux.notes', 'md')).toBe('_aux.notes.md');
  });
  it('removes separators, reserved and control characters, trailing dots', () => {
    expect(safeFilename('../a/b\\c:d*e?f"g<h>i|j\u0007k. ', 'kinora')).toBe(
      'a b c d e f g h i j k.kinora',
    );
    expect(safeFilename('.hidden', 'txt')).toBe('hidden.txt');
  });
  it('is at most 120 chars including the extension, without splitting a character', () => {
    const name = safeFilename('क'.repeat(200), 'vtt');
    expect(name.length).toBeLessThanOrEqual(120);
    expect(name.endsWith('.vtt')).toBe(true);
    const emoji = safeFilename('😀'.repeat(100), 'txt');
    expect(emoji.length).toBeLessThanOrEqual(120);
    expect(emoji).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });
  it('empty or all-invalid names become kinora.<ext>; the extension is cleaned too', () => {
    expect(safeFilename('', 'txt')).toBe('kinora.txt');
    expect(safeFilename(' ../ ', 'srt')).toBe('kinora.srt');
    expect(safeFilename('Joins', '.SRT/x')).toBe('Joins.srtx');
  });
});
