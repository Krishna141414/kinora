// Phonetic key for Hinglish matching (ARCHITECTURE §7.0): Roman and Devanagari spellings of the
// same word land on the same key. Recall-heavy on purpose: it is one ranking signal next to
// keywords and embeddings. Ported from the Phase 1 lab (Spike D) and extended in Phase 2.

const CONS: Record<string, string> = {
  क: 'k',
  ख: 'kh',
  ग: 'g',
  घ: 'gh',
  ङ: 'n',
  च: 'ch',
  छ: 'chh',
  ज: 'j',
  झ: 'jh',
  ञ: 'n',
  ट: 't',
  ठ: 'th',
  ड: 'd',
  ढ: 'dh',
  ण: 'n',
  त: 't',
  थ: 'th',
  द: 'd',
  ध: 'dh',
  न: 'n',
  प: 'p',
  फ: 'ph',
  ब: 'b',
  भ: 'bh',
  म: 'm',
  य: 'y',
  र: 'r',
  ल: 'l',
  व: 'v',
  श: 'sh',
  ष: 'sh',
  स: 's',
  ह: 'h',
};
// ड़/ढ़ as typed Hinglish writes them (ladka, padhna), not the r/rh of §7.0 (DECISIONS 2026-12-16).
const NUKTA: Record<string, string> = { क: 'k', ख: 'kh', ग: 'g', ज: 'z', ड: 'd', ढ: 'dh', फ: 'f' };
const VOWEL: Record<string, string> = {
  अ: 'a',
  आ: 'aa',
  इ: 'i',
  ई: 'ee',
  उ: 'u',
  ऊ: 'oo',
  ऋ: 'ri',
  ए: 'e',
  ऐ: 'ai',
  ओ: 'o',
  औ: 'au',
  ऑ: 'o',
};
const MATRA: Record<string, string> = {
  'ा': 'aa',
  'ि': 'i',
  'ी': 'ee',
  'ु': 'u',
  'ू': 'oo',
  'ृ': 'ri',
  'े': 'e',
  'ै': 'ai',
  'ो': 'o',
  'ौ': 'au',
  'ॉ': 'o',
};
// Precomposed nukta letters (U+0958–U+095F) as base + nukta.
const DECOMPOSE: Record<string, string> = {
  क़: 'क़',
  ख़: 'ख़',
  ग़: 'ग़',
  ज़: 'ज़',
  ड़: 'ड़',
  ढ़: 'ढ़',
  फ़: 'फ़',
};

type Unit = { base: string; c: string; v: string; inherent: boolean; coda: string };

/** One Devanagari word → Latin, with word-final and V C _ C V medial schwa deletion. */
function devanagariToLatin(word: string): string {
  const u: Unit[] = [];
  for (const ch of word.normalize('NFD').replace(/./gu, (c) => DECOMPOSE[c] ?? c)) {
    const last = u.at(-1);
    if (CONS[ch]) u.push({ base: ch, c: CONS[ch]!, v: 'a', inherent: true, coda: '' });
    else if (ch === '़' && last && NUKTA[last.base]) last.c = NUKTA[last.base]!;
    else if (MATRA[ch] && last) Object.assign(last, { v: MATRA[ch], inherent: false });
    else if (ch === '्' && last) Object.assign(last, { v: '', inherent: false });
    else if (VOWEL[ch]) u.push({ base: ch, c: '', v: VOWEL[ch]!, inherent: false, coda: '' });
    else if ((ch === 'ं' || ch === 'ँ') && last) last.coda += 'n';
    else if (ch === 'ः' && last) last.coda += 'h';
  }
  const end = u.at(-1);
  if (end?.inherent && u.length > 1) end.v = '';
  for (let i = u.length - 2; i > 0; i--) {
    const [prev, cur, next] = [u[i - 1]!, u[i]!, u[i + 1]!];
    if (cur.inherent && !cur.coda && prev.v && next.c && next.v) cur.v = '';
  }
  return u.map((x) => x.c + x.v + x.coda).join('');
}

/** Collapses Latin spelling variants (typed Hinglish, English, or transliterated Devanagari). */
function latinKey(word: string): string {
  let s = word
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]/g, '');
  s = s
    .replace(/isation/g, 'ization')
    .replace(/[ts]ion/g, 'shan')
    // English spellings Hindi captions write by sound: -ble/-ple (टेबल), qu (क्वेरी), final -y (मेमोरी).
    .replace(/([bp])le$/, '$1al')
    .replace(/qu(?=[aeiou])/g, 'kv')
    .replace(/(?<=..)y$/, 'i')
    .replace(/c+h?c+h/g, 'ch')
    .replace(/ck/g, 'k')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c(?!h)/g, 'k')
    .replace(/q/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/w/g, 'v')
    .replace(/ph/g, 'f')
    .replace(/z/g, 'j')
    .replace(/chh/g, 'ch')
    .replace(/(ch)+/g, 'ch')
    .replace(/([kgjtdb])h/g, '$1')
    .replace(/sh/g, 's')
    .replace(/([aeiou])y(?=[aeiou])/g, '$1')
    // Vowel spelling is the least stable part of Roman Hindi: every vowel run becomes "a".
    .replace(/[aeiou]+/g, 'a')
    // Anusvara before a labial is said "m" (कंपाइलर = kampailar).
    .replace(/n(?=[pb])/g, 'm');
  // Nasal endings (nahin/nahi, donon/dono) and final vowels are typed inconsistently. Short
  // words keep their n, or "join" would become "j" and match the very common "jo".
  if (s.length > 3) s = s.replace(/(?<=a)n$/, '');
  if (s.length > 1) s = s.replace(/a$/, '');
  return s.replace(/(?<=a)h$/, '').replace(/(.)\1+/g, '$1');
}

const DEVANAGARI = /[ऀ-ॿ]/;
const tokens = (text: string) =>
  text
    .normalize('NFC')
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean);

/**
 * One phonetic key per token, space-joined (stored as `textPhonetic`, also used on queries).
 * Not idempotent by design: final vowels and nasals are dropped, so a key is never re-keyed.
 * @example toPhoneticKey('paise kaise') === toPhoneticKey('पैसे कैसे') // true
 */
export function toPhoneticKey(text: string): string {
  return tokens(text)
    .map((t) => latinKey(DEVANAGARI.test(t) ? devanagariToLatin(t) : t))
    .filter(Boolean)
    .join(' ');
}

/**
 * Devanagari → Latin and lowercase, keeping the spelling (for sorting Topic labels).
 * @example toRoman('SQL जॉइन') // 'sql join'
 */
export function toRoman(text: string): string {
  return text
    .normalize('NFC')
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => (DEVANAGARI.test(t) ? t.replace(/[ऀ-ॿ]+/g, devanagariToLatin) : t).toLowerCase())
    .join(' ');
}
