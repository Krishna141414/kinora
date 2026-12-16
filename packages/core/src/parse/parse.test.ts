import { describe, expect, it } from 'vitest';
import {
  MAX_TRANSCRIPT_CHARS,
  parseClock,
  parseJson3,
  parsePanelRows,
  parseSrt,
  parseTranscript,
  parseVtt,
  parseYouTubeCopy,
  type Cue,
} from '../index';
import * as T from './__fixtures__/transcripts';
import { json3Auto, json3Devanagari, json3Manual, panelRows } from './__fixtures__/json3';

const value = <V>(r: { ok: true; value: V } | { ok: false; error: unknown }): V => {
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r.error)}`);
  return r.value;
};
const texts = (cues: Cue[]) => cues.map((c) => c.text);

describe('parseClock', () => {
  it.each([
    ['0:00', 0],
    ['4:05', 245],
    ['59:58', 3598],
    ['1:00:03', 3603],
    ['12:34:56', 45296],
  ])('%s → %d s', (s, n) => expect(parseClock(s)).toBe(n));
  it.each(['1:75', '61:00:00x', 'abc', '1:2', ''])('rejects %s', (s) =>
    expect(parseClock(s)).toBeNull(),
  );
});

describe('parseYouTubeCopy', () => {
  it('reads timestamp + text line pairs; end = next start, last + 5 s', () => {
    const { cues } = value(parseYouTubeCopy(T.copyTwoLine));
    expect(cues).toEqual([
      { start: 0, end: 4, text: 'namaste dosto aaj hum SQL joins padhenge' },
      { start: 4, end: 9, text: 'pehle inner join samajhte hain' },
      { start: 9, end: 14, text: 'inner join dono tables ki matching rows deta hai' },
    ]);
  });
  it('reads same-line timestamps', () => {
    expect(texts(value(parseYouTubeCopy(T.copySameLine)).cues)).toEqual([
      'welcome to the recursion lecture',
      'a function that calls itself is recursive',
      'every recursion needs a base case',
    ]);
  });
  it('keeps a spoken time at the start of a text line as text when times have their own lines', () => {
    const { cues } = value(
      parseYouTubeCopy('0:00\nhello class\n5:00\n10:30 tak break hai\n5:04\nphir joins'),
    );
    expect(cues).toEqual([
      { start: 0, end: 300, text: 'hello class' },
      { start: 300, end: 304, text: '10:30 tak break hai' },
      { start: 304, end: 309, text: 'phir joins' },
    ]);
  });
  it('reads h:mm:ss and merges untimed lines into the previous cue', () => {
    const { cues } = value(parseYouTubeCopy(T.copyHours));
    expect(cues.map((c) => c.start)).toEqual([3598, 3603, 3610]);
    expect(cues[1]!.text).toBe('now we start graphs and adjacency lists');
  });
  it('returns chapter headings separately', () => {
    const { cues, chapters } = value(parseYouTubeCopy(T.copyChapters));
    expect(chapters).toEqual([
      { t: 0, title: 'Introduction' },
      { t: 90, title: 'First normal form' },
    ]);
    expect(texts(cues)).not.toContain('First normal form');
    expect(cues).toHaveLength(4);
  });
  it('skips blank lines and spoken-duration lines', () => {
    const { cues } = value(parseYouTubeCopy(T.copyBlankLines));
    expect(texts(cues)).toEqual([
      'binary search sorted array par chalta hai',
      'mid element se compare karo',
      'left ya right half chuno',
    ]);
    expect(cues.map((c) => c.start)).toEqual([0, 7, 62]);
  });
  it('keeps Devanagari and Roman text as written', () => {
    expect(value(parseYouTubeCopy(T.copyHinglish)).cues[0]!.text).toBe('आज हम deadlock समझेंगे');
  });
  it('rejects text with no timestamps (E_TRANSCRIPT_PARSE, line 1)', () => {
    const r = parseYouTubeCopy('just some notes\nwith no times');
    expect(r).toMatchObject({ ok: false, error: { code: 'E_TRANSCRIPT_PARSE', at: 1 } });
  });
  it('rejects an impossible timestamp with its line number', () => {
    const r = parseYouTubeCopy('0:00\nhello\n1:75\nworld');
    expect(r).toMatchObject({ ok: false, error: { code: 'E_TRANSCRIPT_PARSE', at: 3 } });
  });
  it('rejects empty input', () => {
    expect(parseYouTubeCopy('  \n ')).toMatchObject({
      ok: false,
      error: { code: 'E_TRANSCRIPT_PARSE' },
    });
  });
  it('parses ~5 MB in linear time (< 3 s under parallel load) and refuses more than the limit', () => {
    const pair = '12:34\nek line jo bahut baar repeat hoti hai lecture mein\n';
    const big = pair.repeat(Math.floor((MAX_TRANSCRIPT_CHARS - 10) / pair.length));
    const t0 = Date.now();
    expect(value(parseYouTubeCopy(big)).cues.length).toBeGreaterThan(80_000);
    // gstack-timing-ok: guards against a quadratic parser (minutes at 80k cues); 1 s flaked under parallel test load (Krishna kept 3 s, 2026-12-16)
    expect(Date.now() - t0).toBeLessThan(3000);
    expect(parseYouTubeCopy(big + pair.repeat(5))).toMatchObject({
      ok: false,
      error: { code: 'E_TRANSCRIPT_PARSE' },
    });
  });
});

describe('parseSrt / parseVtt', () => {
  it('reads SRT, strips tags and decodes entities, joins wrapped lines', () => {
    expect(value(parseSrt(T.srt))).toEqual([
      { start: 0, end: 3.5, text: 'Welcome to the DBMS course.' },
      { start: 3.5, end: 8, text: 'Today: keys & constraints. Primary key first.' },
    ]);
  });
  it('rejects a broken SRT timing line with its line number', () => {
    const r = parseSrt('1\n00:00:01,000 --> banana\nhi\n');
    expect(r).toMatchObject({ ok: false, error: { code: 'E_TRANSCRIPT_PARSE', at: 2 } });
  });
  it('reads VTT with cue ids, settings, NOTE blocks and inline timestamps', () => {
    expect(value(parseVtt(T.vtt))).toEqual([
      { start: 0, end: 4, text: 'Gradient descent moves downhill.' },
      { start: 4, end: 9.25, text: 'The learning rate sets the step.' },
    ]);
  });
  it('rejects VTT without the WEBVTT header', () => {
    expect(parseVtt('00:00.000 --> 00:01.000\nhi')).toMatchObject({ ok: false, error: { at: 1 } });
  });
});

describe('parseJson3', () => {
  it('reads a manual track and skips events without text', () => {
    const { cues, isAuto } = value(parseJson3(json3Manual));
    expect(isAuto).toBe(false);
    expect(cues).toEqual([
      { start: 0, end: 3, text: 'Welcome to the course.' },
      { start: 3, end: 7, text: 'Today we learn joins.' },
    ]);
  });
  it('json3 auto: joins word pieces, drops newline events and [Music], gives each word once', () => {
    const { cues, isAuto } = value(parseJson3(json3Auto));
    expect(isAuto).toBe(true);
    expect(texts(cues)).toEqual(['aaj hum joins', 'padhenge', 'inner join']);
    expect(
      cues
        .map((c) => c.text)
        .join(' ')
        .match(/padhenge/g),
    ).toHaveLength(1);
  });
  it('clamps auto-track ends to the next start', () => {
    const { cues } = value(parseJson3(json3Auto));
    expect(cues[0]).toMatchObject({ start: 0.5, end: 2.9 });
    expect(cues[1]).toMatchObject({ start: 2.9, end: 8 });
  });
  it('reads a Devanagari track', () => {
    expect(texts(value(parseJson3(json3Devanagari)).cues)).toEqual(['आज हम इनहेरिटेंस', 'पढ़ेंगे']);
  });
  it('json3 bad event → E_YT_CAPTIONS_READ with its index', () => {
    const r = parseJson3({
      events: [
        { tStartMs: 0, segs: [{ utf8: 'ok' }] },
        { tStartMs: -5, segs: [] },
      ],
    });
    expect(r).toMatchObject({ ok: false, error: { code: 'E_YT_CAPTIONS_READ', at: 1 } });
    expect(parseJson3('nope')).toMatchObject({ ok: false, error: { code: 'E_YT_CAPTIONS_READ' } });
    expect(parseJson3({ events: [] })).toMatchObject({
      ok: false,
      error: { code: 'E_YT_NO_CAPTIONS' },
    });
  });
});

describe('parsePanelRows', () => {
  it('reads transcript-panel rows; skips empty rows; end = next start, last + 5 s', () => {
    expect(value(parsePanelRows(panelRows))).toEqual([
      { start: 0, end: 6, text: 'aaj hum stack padhenge' },
      { start: 6, end: 3723, text: 'stack LIFO hota hai' },
      { start: 3723, end: 3728, text: 'push aur pop' },
    ]);
  });
  it('rejects a row with a bad time, with its index', () => {
    expect(
      parsePanelRows([
        { time: '0:00', text: 'a' },
        { time: 'x', text: 'b' },
      ]),
    ).toMatchObject({
      ok: false,
      error: { code: 'E_YT_CAPTIONS_READ', at: 1 },
    });
  });
});

describe('parseTranscript (paste box)', () => {
  it('detects VTT, SRT and YouTube copy', () => {
    expect(value(parseTranscript(T.vtt)).cues).toHaveLength(2);
    expect(value(parseTranscript(T.srt)).cues).toHaveLength(2);
    expect(value(parseTranscript('﻿' + T.copyChapters)).chapters).toHaveLength(2);
  });
});
