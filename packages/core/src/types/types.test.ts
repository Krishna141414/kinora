import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  LectureSchema,
  MomentSchema,
  SegmentIdSchema,
  SegmentSchema,
  WindowSchema,
  err,
  ok,
  type SegmentId,
} from '../index';

const base = {
  id: 'L1',
  title: 'DBMS lecture 3',
  durationSec: 3600,
  language: 'hi',
  subject: 'sql',
  customTerms: [],
  tier: 'fast',
  models: { embed: { id: 'e5-small', revision: 'abc' } },
  features: { screenText: false, pictures: false },
  status: 'ready',
  progress: { stage: 'done', processedSec: 3600, totalSec: 3600 },
  stats: {
    speechSec: 3400,
    silenceSkippedSec: 200,
    framesSampled: 0,
    framesKept: 0,
    ocrFrames: 0,
    rtf: 0,
  },
  createdAt: 1,
  updatedAt: 2,
} as const;

const file = {
  name: 'a.mp4',
  size: 10,
  lastModified: 1,
  type: 'video/mp4',
  durationSec: 3600,
  fingerprint: 'f',
};
const youtube = {
  ...base,
  sourceType: 'youtube',
  youtubeId: 'dQw4w9WgXcQ',
  transcriptSource: 'captions',
  captionTrack: { lang: 'hi', kind: 'auto', translated: false, label: 'Hindi (auto)' },
  listenedRanges: [[0, 60]],
};

const issuePaths = (r: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  r.error?.issues.map((i) => i.path.join('.')) ?? [];

describe('LectureSchema', () => {
  it('accepts a file lecture', () => {
    expect(
      LectureSchema.safeParse({ ...base, sourceType: 'file', transcriptSource: 'asr', file })
        .success,
    ).toBe(true);
  });
  it('accepts a YouTube caption lecture with only an embed model', () => {
    expect(LectureSchema.safeParse(youtube).success).toBe(true);
  });
  it('accepts a sample lecture', () => {
    expect(
      LectureSchema.safeParse({ ...base, sourceType: 'sample', transcriptSource: 'asr' }).success,
    ).toBe(true);
  });
  it('rejects a YouTube lecture without a video id', () => {
    const noId = { ...youtube, youtubeId: undefined };
    expect(issuePaths(LectureSchema.safeParse(noId))).toContain('youtubeId');
  });
  it('rejects a YouTube video id that is not 11 characters', () => {
    expect(issuePaths(LectureSchema.safeParse({ ...youtube, youtubeId: 'dQw4w9WgXc' }))).toContain(
      'youtubeId',
    );
  });
  it('rejects a YouTube lecture that carries a file', () => {
    expect(issuePaths(LectureSchema.safeParse({ ...youtube, file }))).toContain('file');
  });
  it('rejects a file lecture without its file', () => {
    expect(
      issuePaths(LectureSchema.safeParse({ ...base, sourceType: 'file', transcriptSource: 'asr' })),
    ).toContain('file');
  });
  it('rejects a listened range that ends before it starts', () => {
    expect(LectureSchema.safeParse({ ...youtube, listenedRanges: [[60, 10]] }).success).toBe(false);
  });
  it('rejects an unknown transcript source', () => {
    expect(LectureSchema.safeParse({ ...youtube, transcriptSource: 'scraped' }).success).toBe(
      false,
    );
  });
});

describe('row schemas', () => {
  it('parses a speech segment from captions and brands its id', () => {
    const s = SegmentSchema.parse({
      id: 'L1/seg/0',
      lectureId: 'L1',
      source: 'speech',
      tag: 'said',
      start: 0,
      end: 4,
      text: 'aaj hum joins padhenge',
      textPhonetic: 'aj ham jans padang',
      lang: 'mixed',
    });
    const id: SegmentId = s.id;
    expect(id).toBe('L1/seg/0');
  });
  it('rejects a segment whose end is before its start', () => {
    expect(
      SegmentSchema.safeParse({
        id: 's',
        lectureId: 'L1',
        source: 'speech',
        tag: 'said',
        start: 5,
        end: 1,
        text: 'x',
        textPhonetic: 'x',
        lang: 'en',
      }).success,
    ).toBe(false);
  });
  it('parses a window with and without its embedding', () => {
    const w = {
      id: 'L1/win/0',
      lectureId: 'L1',
      start: 0,
      end: 25,
      segmentIds: ['L1/seg/0'],
      text: 't',
      textPhonetic: 't',
    };
    expect(WindowSchema.safeParse(w).success).toBe(true);
    expect(WindowSchema.safeParse({ ...w, embedding: new Float32Array(8) }).success).toBe(true);
    expect(WindowSchema.safeParse({ ...w, embedding: [1, 2] }).success).toBe(false);
  });
  it('allows a moment without a depth label (below the label cut-off)', () => {
    expect(
      MomentSchema.safeParse({
        id: 'L1/m/0',
        start: 10,
        end: 70,
        jumpAt: 8,
        depth: null,
        confidence: 0.2,
        tags: ['said'],
        score: 0.7,
        queryCoverage: 1,
        preview: { text: 'joins', highlights: [[0, 5]] },
      }).success,
    ).toBe(true);
  });
});

describe('errors and Result', () => {
  it('has every ARCHITECTURE §14 code including the YouTube ones', () => {
    for (const c of [
      'E_YT_NO_CAPTIONS',
      'E_YT_CAPTIONS_READ',
      'E_LISTEN_PERMISSION',
      'E_TRANSCRIPT_PARSE',
      'E_PACK_INVALID',
      'E_RELINK_MISMATCH',
    ])
      expect(ERROR_CODES).toContain(c);
  });
  it('builds ok and err values', () => {
    expect(ok(3)).toEqual({ ok: true, value: 3 });
    expect(err('E_TRANSCRIPT_PARSE', 'bad line', { at: 7 })).toEqual({
      ok: false,
      error: { code: 'E_TRANSCRIPT_PARSE', message: 'bad line', at: 7 },
    });
  });
  it('brands ids at the type level only', () => {
    // @ts-expect-error a plain string is not a SegmentId
    const bad: SegmentId = 'x';
    expect(SegmentIdSchema.parse(bad)).toBe('x');
  });
});
