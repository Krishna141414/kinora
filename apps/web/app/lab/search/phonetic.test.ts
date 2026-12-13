import { describe, expect, it } from 'vitest';
import { toPhoneticKey } from './phonetic';

// ARCHITECTURE §7.0 pairs. The 10 pairs from the Hinglish clip's real ASR output are added
// once Spike A has produced it (Phase 2 grows this to ≥ 40).
const SAME: [string, string][] = [
  ['paise kaise bachaye', 'पैसे कैसे बचाएं'],
  ['bahut', 'बहुत'],
  ['zaroori', 'ज़रूरी'],
  ['jaruri', 'ज़रूरी'],
  ['samajh', 'समझ'],
  ['recursion ka base case', 'रिकर्शन का बेस केस'],
  ['samajhna', 'समझना'],
  ['nahin', 'नहीं'],
  ['nahi', 'नहीं'],
  ['station', 'स्टेशन'],
  ['kamal', 'कमल'],
];

describe('toPhoneticKey', () => {
  it.each(SAME)('%s ≡ %s', (roman, deva) => {
    expect(toPhoneticKey(roman)).toBe(toPhoneticKey(deva));
  });
  it('gives one key per token', () => {
    expect(toPhoneticKey('group by clause').split(' ')).toHaveLength(3);
  });
  it('keeps different words apart', () => {
    expect(toPhoneticKey('group')).not.toBe(toPhoneticKey('table'));
  });
});
