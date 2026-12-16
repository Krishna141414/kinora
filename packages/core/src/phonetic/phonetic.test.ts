import { describe, expect, it } from 'vitest';
import { toPhoneticKey, toRoman } from '../index';

// ARCHITECTURE §7.0: Roman (typed Hinglish / English) ↔ Devanagari (Hindi captions, ASR).
const HINDI: [string, string][] = [
  ['paise kaise bachaye', 'पैसे कैसे बचाएं'],
  ['bahut', 'बहुत'],
  ['zaroori', 'ज़रूरी'],
  ['jaruri', 'ज़रूरी'],
  ['samajh', 'समझ'],
  ['samajhna', 'समझना'],
  ['nahin', 'नहीं'],
  ['nahi', 'नहीं'],
  ['kamal', 'कमल'],
  ['kya', 'क्या'],
  ['kyunki', 'क्योंकि'],
  ['dekho', 'देखो'],
  ['matlab', 'मतलब'],
  ['yaani', 'यानी'],
  ['padhenge', 'पढ़ेंगे'],
  ['ladka', 'लड़का'],
  ['accha', 'अच्छा'],
  ['theek', 'ठीक'],
  ['sabse', 'सबसे'],
  ['kitna', 'कितना'],
  ['dono', 'दोनों'],
  ['sawal', 'सवाल'],
  ['jawab', 'जवाब'],
  ['hota hai', 'होता है'],
  ['phir', 'फिर'],
  ['shuru', 'शुरू'],
];

// English technical words as Hindi auto-captions write them in Devanagari.
const ENGLISH_IN_DEVANAGARI: [string, string][] = [
  ['recursion ka base case', 'रिकर्शन का बेस केस'],
  ['station', 'स्टेशन'],
  ['inheritance', 'इनहेरिटेंस'],
  ['database', 'डेटाबेस'],
  ['function', 'फंक्शन'],
  ['variable', 'वेरिएबल'],
  ['table', 'टेबल'],
  ['query', 'क्वेरी'],
  ['array', 'ऐरे'],
  ['loop', 'लूप'],
  ['stack', 'स्टैक'],
  ['pointer', 'पॉइंटर'],
  ['server', 'सर्वर'],
  ['compiler', 'कंपाइलर'],
  ['tree', 'ट्री'],
  ['graph', 'ग्राफ'],
  ['network', 'नेटवर्क'],
  ['memory', 'मेमोरी'],
  ['normalization', 'नॉर्मलाइज़ेशन'],
];

describe('toPhoneticKey', () => {
  it('has at least 40 pairs, at least 5 of them English terms in Devanagari', () => {
    expect(HINDI.length + ENGLISH_IN_DEVANAGARI.length).toBeGreaterThanOrEqual(40);
    expect(ENGLISH_IN_DEVANAGARI.length).toBeGreaterThanOrEqual(5);
  });
  it.each([...HINDI, ...ENGLISH_IN_DEVANAGARI])('%s ≡ %s', (roman, deva) => {
    expect(toPhoneticKey(roman)).toBe(toPhoneticKey(deva));
  });
  it.each([
    ['phal', 'fal'],
    ['wala', 'vala'],
    ['zameen', 'jamin'],
    ['meera', 'mira'],
    ['pool', 'pul'],
    ['achha', 'accha'],
    ['Normalisation', 'normalization'],
  ])('collapses spelling variants: %s ≡ %s', (a, b) => {
    expect(toPhoneticKey(a)).toBe(toPhoneticKey(b));
  });
  it('gives one key per token, punctuation dropped', () => {
    expect(toPhoneticKey('GROUP BY, clause!').split(' ')).toHaveLength(3);
  });
  it('keeps different words apart', () => {
    for (const [a, b] of [
      ['group', 'table'],
      ['stack', 'queue'],
      ['join', 'jo'],
      ['join', 'index'],
    ])
      expect(toPhoneticKey(a!)).not.toBe(toPhoneticKey(b!));
  });
  it('is the same for composed and decomposed Unicode', () => {
    expect(toPhoneticKey('ज़रूरी'.normalize('NFD'))).toBe(toPhoneticKey('ज़रूरी'.normalize('NFC')));
  });
  it('returns an empty key for text with no letters', () => {
    expect(toPhoneticKey(' — !! ')).toBe('');
  });
});

describe('toRoman', () => {
  it('transliterates Devanagari and lowercases Latin, without collapsing spellings', () => {
    expect(toRoman('पैसे')).toBe('paise');
    expect(toRoman('SQL जॉइन')).toBe('sql join');
  });
  it('is idempotent', () => {
    for (const s of ['पैसे कैसे बचाएं', 'Recursion का Base Case'])
      expect(toRoman(toRoman(s))).toBe(toRoman(s));
  });
});
