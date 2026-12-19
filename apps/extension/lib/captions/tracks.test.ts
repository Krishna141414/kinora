import { describe, expect, it } from 'vitest';
import {
  acceptCaption,
  spokenLang,
  type CaptionTrack,
  captionVideoId,
  devanagariShare,
  isTimedTextUrl,
  pickTrack,
  timedTextInfo,
} from './tracks';

const url = (q: string) => `https://www.youtube.com/api/timedtext?${q}`;
const track = (languageCode: string, kind: CaptionTrack['kind']): CaptionTrack => ({
  languageCode,
  kind,
  name: `${languageCode} ${kind}`,
  vssId: `${kind === 'asr' ? 'a' : ''}.${languageCode}`,
});
const hiAuto = track('hi', 'asr');
const hiManual = track('hi', 'manual');
const enManual = track('en', 'manual');
const bnAuto = track('bn', 'asr');

describe('isTimedTextUrl', () => {
  it('matches only the player caption endpoint', () => {
    expect(isTimedTextUrl(url('v=abc&lang=en&fmt=json3'))).toBe(true);
    expect(isTimedTextUrl('/api/timedtext?v=abc')).toBe(true); // relative, as the player writes it
    expect(isTimedTextUrl('https://www.youtube.com/watch?v=abc')).toBe(false);
    expect(isTimedTextUrl('not a url ::')).toBe(false);
  });
});

describe('timedTextInfo / captionVideoId', () => {
  it('reads video, language, kind and translation from the request', () => {
    expect(timedTextInfo(url('v=yE6tIle64tU&lang=hi&kind=asr&fmt=json3'))).toEqual({
      videoId: 'yE6tIle64tU',
      lang: 'hi',
      kind: 'asr',
      tlang: null,
    });
    expect(timedTextInfo(url('v=abc&lang=en&tlang=hi'))?.tlang).toBe('hi');
    expect(captionVideoId(url('v=yE6tIle64tU&lang=hi'))).toBe('yE6tIle64tU');
    expect(captionVideoId(url('lang=hi'))).toBeNull();
    expect(timedTextInfo('https://www.youtube.com/watch?v=abc')).toBeNull();
  });
});

describe('acceptCaption', () => {
  it('drops a late response for the previous video (SPA navigation)', () => {
    expect(acceptCaption(url('v=A&lang=en'), 'B')).toBe(false);
    expect(acceptCaption(url('v=A&lang=en'), 'A')).toBe(true);
    expect(acceptCaption(url('lang=en'), 'A')).toBe(false);
  });
});

describe('pickTrack', () => {
  it('prefers a manual track in the spoken language (spoken = the auto track language)', () => {
    expect(pickTrack([hiAuto, enManual, hiManual])).toEqual(hiManual);
  });
  it('prefers the spoken language over a manual translation', () => {
    expect(pickTrack([enManual, hiAuto])).toEqual(hiAuto);
  });
  it('uses the given spoken language when several auto tracks exist', () => {
    expect(pickTrack([bnAuto, hiAuto], 'hi')).toEqual(hiAuto);
    expect(pickTrack([track('en-US', 'asr'), hiAuto], 'en')).toEqual(track('en-US', 'asr'));
  });
  it('falls back to a manual track, then any auto track, when the spoken language is unknown', () => {
    expect(pickTrack([enManual])).toEqual(enManual);
    expect(pickTrack([bnAuto, hiAuto])).toEqual(bnAuto);
    expect(pickTrack([bnAuto, enManual, hiAuto])).toEqual(enManual);
    expect(pickTrack([])).toBeNull();
  });
});

describe('devanagariShare', () => {
  it('is the Devanagari part of the letters', () => {
    const mixed = devanagariShare('यह SQL है');
    expect(mixed).toBeGreaterThanOrEqual(0.5);
    expect(mixed).toBeLessThanOrEqual(0.7);
    expect(devanagariShare('hello')).toBe(0);
    expect(devanagariShare('नमस्ते')).toBe(1);
    expect(devanagariShare('12 :: 34')).toBe(0);
  });
});

describe('spokenLang', () => {
  it('takes the language of the default audio track (the original, not a dub)', () => {
    const audio = [{ audioTrackId: 'hi.4' }, { audioTrackId: 'bn.10' }];
    expect(spokenLang(audio, undefined)).toBe('hi');
    expect(spokenLang(audio, 1)).toBe('bn');
  });
  it('keeps a region code and returns undefined without an audio track id', () => {
    expect(spokenLang([{ audioTrackId: 'en-US.4' }], 0)).toBe('en-US');
    expect(spokenLang([{}], 0)).toBeUndefined();
    expect(spokenLang([], 0)).toBeUndefined();
  });
  it('makes pickTrack choose the spoken auto track over a wrong-language one', () => {
    const bn = { languageCode: 'bn', kind: 'asr' as const, name: '', vssId: 'a.bn' };
    const hi = { languageCode: 'hi', kind: 'asr' as const, name: '', vssId: 'a.hi' };
    expect(pickTrack([bn, hi], spokenLang([{ audioTrackId: 'hi.4' }], 0))).toBe(hi);
  });
});
