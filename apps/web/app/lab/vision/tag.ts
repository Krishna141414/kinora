// Spike C: tag an OCR'd frame as code / slide / picture (ARCHITECTURE §5.5).

const KEYWORDS =
  /\b(def|for|while|return|class|import|select|from|where|group by|join|int|print|console|function|const|let)\b/gi;
const SYMBOLS = [/[(){}[\]]/, /;/, /=>|[^=!<>]=[^=]/, /^(?: {2,}|\t)\S/m];

/** Code when keywords + symbol classes reach the threshold. shortcut: threshold 3, tuned in Spike C. */
export function tagFrame(text: string): 'code' | 'slide' | 'picture' {
  if (!text.trim()) return 'picture';
  const words = new Set((text.match(KEYWORDS) ?? []).map((k) => k.toLowerCase()));
  const score = words.size + SYMBOLS.filter((re) => re.test(text)).length;
  return score >= 3 ? 'code' : 'slide';
}
