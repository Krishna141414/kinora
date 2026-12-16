/**
 * Script-based language of a segment: mostly Devanagari letters → `hi`, some → `mixed`.
 * Roman Hinglish counts as `en` (no word lists in V1).
 * @example detectLang('aaj hum SQL joins पढ़ेंगे') // 'mixed'
 */
export function detectLang(text: string): 'en' | 'hi' | 'mixed' {
  const deva = text.match(/[ऀ-ॿ]/g)?.length ?? 0;
  const latin = text.match(/[A-Za-z]/g)?.length ?? 0;
  if (!deva) return 'en';
  return deva / (deva + latin) > 0.5 ? 'hi' : 'mixed';
}
