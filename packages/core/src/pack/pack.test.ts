import { describe, expect, it } from 'vitest';
import {
  PACK_FORMAT,
  PACK_LIMITS,
  PackManifestSchema,
  decodeClip,
  decodeEmbeddings,
  encodeClip,
  encodeEmbeddings,
  isAllowedEntry,
  sha256Hex,
  upgradeManifest,
} from './index';

const HASH = 'a'.repeat(64);
const base = {
  app: 'kinora',
  packFormat: 1,
  appVersion: '1.0.0',
  createdAt: '2026-12-16T10:00:00.000Z',
  models: { embed: { id: 'Xenova/multilingual-e5-small', revision: 'main' } },
  dims: { embed: 384 },
  counts: { segments: 2, windows: 1, frames: 0, topics: 0 },
  files: { 'segments.json': HASH, 'windows.json': HASH },
};
const lecture = {
  title: 'Joins',
  transcriptSource: 'captions',
  language: 'hi',
  subject: 'sql',
  customTerms: [],
};
const youtube = {
  ...base,
  lecture: {
    ...lecture,
    sourceType: 'youtube',
    youtubeId: 'dQw4w9WgXcQ',
    captionTrack: { lang: 'hi', kind: 'auto', translated: false, label: 'Hindi (auto)' },
  },
};
const file = {
  ...base,
  lecture: {
    ...lecture,
    sourceType: 'file',
    transcriptSource: 'asr',
    file: { name: 'dbms-4.mp4', size: 1_000, durationSec: 60, fingerprint: 'abc' },
  },
};

describe('PackManifestSchema', () => {
  it('round-trips YouTube and file manifests through JSON', () => {
    for (const m of [youtube, file]) {
      const parsed = PackManifestSchema.parse(JSON.parse(JSON.stringify(m)));
      expect(parsed).toEqual(m);
    }
  });
  it('a YouTube Pack needs a valid video id and never carries a file', () => {
    const bad = [
      { ...youtube, lecture: { ...youtube.lecture, youtubeId: undefined } },
      { ...youtube, lecture: { ...youtube.lecture, youtubeId: 'not-an-id' } },
      { ...youtube, lecture: { ...youtube.lecture, file: file.lecture.file } },
    ];
    for (const m of bad) expect(PackManifestSchema.safeParse(m).success).toBe(false);
  });
  it('a file Pack needs file info and has no video id', () => {
    const noFile = { ...file, lecture: { ...file.lecture, file: undefined } };
    expect(PackManifestSchema.safeParse(noFile).success).toBe(false);
    expect(
      PackManifestSchema.safeParse({
        ...file,
        lecture: { ...file.lecture, youtubeId: 'dQw4w9WgXcQ' },
      }).success,
    ).toBe(false);
  });
  it('a YouTube Pack lists no thumbs/ or slides/ files; checksums are 64 hex', () => {
    const thumbs = { ...youtube, files: { ...youtube.files, 'thumbs/f1.webp': HASH } };
    expect(PackManifestSchema.safeParse(thumbs).success).toBe(false);
    const fileThumbs = { ...file, files: { ...file.files, 'thumbs/f1.webp': HASH } };
    expect(PackManifestSchema.safeParse(fileThumbs).success).toBe(true);
    const self = { ...file, files: { ...file.files, 'manifest.json': HASH } };
    expect(PackManifestSchema.safeParse(self).success).toBe(false);
    const badHash = { ...file, files: { 'segments.json': 'xyz' } };
    expect(PackManifestSchema.safeParse(badHash).success).toBe(false);
  });
});

describe('isAllowedEntry', () => {
  it('allows exact names and media folders for file Packs only', () => {
    expect(isAllowedEntry('segments.json', 'youtube')).toBe(true);
    expect(isAllowedEntry('thumbs/a.webp', 'youtube')).toBe(false);
    expect(isAllowedEntry('slides/a.jpg', 'youtube')).toBe(false);
    expect(isAllowedEntry('thumbs/a.webp', 'file')).toBe(true);
    expect(isAllowedEntry('slides/a.jpg', 'file')).toBe(true);
  });
  it('rejects traversal, absolute and odd names', () => {
    for (const name of [
      '../x',
      'thumbs/../x.webp',
      '/segments.json',
      'thumbs\\a.webp',
      'C:/x.json',
      'thumbs/a.png',
      'thumbs/a/b.webp',
      'evil.js',
      'segments.json/',
      '',
    ])
      expect(isAllowedEntry(name, 'file'), name).toBe(false);
  });
  it('limits match DATABASE §6', () => {
    expect(PACK_LIMITS).toEqual({
      fileBytes: 300 * 1024 * 1024,
      totalBytes: 400 * 1024 * 1024,
      entries: 5000,
      maxRatio: 100,
    });
  });
});

describe('binary layouts', () => {
  const vecs = [new Float32Array([1, -2.5, 0.125]), new Float32Array([0, 3e-8, -1e6])];
  it('embeddings round-trip as Float32 LE', () => {
    const bytes = encodeEmbeddings(vecs, 3);
    expect(bytes.byteLength).toBe(2 * 3 * 4);
    expect(new DataView(bytes.buffer).getFloat32(4, true)).toBe(-2.5);
    const back = decodeEmbeddings(bytes, 2, 3);
    expect(back.ok && back.value).toEqual(vecs);
  });
  it('wrong length or non-finite values are errors, not garbage', () => {
    expect(decodeEmbeddings(new Uint8Array(23), 2, 3)).toMatchObject({
      ok: false,
      error: { code: 'E_PACK_INVALID' },
    });
    const nan = encodeEmbeddings([new Float32Array([NaN, 0, 0])], 3);
    expect(decodeEmbeddings(nan, 1, 3).ok).toBe(false);
    expect(() => encodeEmbeddings([new Float32Array(2)], 3)).toThrow();
  });
  it('clip vectors quantise to Int8 with error ≤ 1/127 of the max', () => {
    const v = [new Float32Array([0.9, -0.3, 0.01, -0.9]), new Float32Array(4)];
    const bytes = encodeClip(v, 4);
    expect(bytes.byteLength).toBe(2 * (4 + 4));
    const back = decodeClip(bytes, 2, 4);
    if (!back.ok) throw new Error('decode failed');
    v[0]!.forEach((x, i) =>
      expect(Math.abs(back.value[0]![i]! - x)).toBeLessThanOrEqual(0.9 / 127),
    );
    expect([...back.value[1]!]).toEqual([0, 0, 0, 0]);
    expect(decodeClip(bytes.slice(1), 2, 4).ok).toBe(false);
  });
});

describe('sha256Hex', () => {
  it('matches the FIPS 180-2 "abc" vector', async () => {
    expect(await sha256Hex(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});

describe('upgradeManifest', () => {
  it('format 1 parses as is', () => {
    expect(PACK_FORMAT).toBe(1);
    const r = upgradeManifest(JSON.parse(JSON.stringify(youtube)));
    expect(r.ok && r.value).toEqual(youtube);
  });
  it('a newer, missing or invalid format is E_PACK_INVALID', () => {
    for (const raw of [{ ...youtube, packFormat: 2 }, { ...youtube, packFormat: 0 }, {}, null, 'x'])
      expect(upgradeManifest(raw)).toMatchObject({ ok: false, error: { code: 'E_PACK_INVALID' } });
  });
  it('says when the Pack is from a newer Kinora', () => {
    const r = upgradeManifest({ ...youtube, packFormat: 2 });
    expect(!r.ok && r.error.message).toMatch(/newer/i);
  });
});
