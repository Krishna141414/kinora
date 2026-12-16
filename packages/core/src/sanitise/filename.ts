const MAX = 120;
const RESERVED = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i;
// Path separators, characters Windows forbids, control and bidi-override characters.
const BAD = /[/\\:*?"<>|\u0000-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/**
 * A download name that is safe on Windows, macOS and Linux (SECURITY §5): no separators or
 * control characters, no reserved device names, no leading/trailing dots, ≤ 120 chars with `.ext`.
 * @example safeFilename('CON', 'txt') // '_CON.txt'
 */
export function safeFilename(name: string, ext: string): string {
  const e =
    ext
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 10) || 'txt';
  let base = name
    .normalize('NFC')
    .replace(BAD, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '');
  if (RESERVED.test(base)) base = `_${base}`;
  // Cut by code point, so a surrogate pair is never split.
  const room = MAX - e.length - 1;
  const chars = Array.from(base).slice(0, room);
  while (chars.join('').length > room) chars.pop();
  base = chars.join('').replace(/[\s.]+$/, '');
  return `${base || 'kinora'}.${e}`;
}
