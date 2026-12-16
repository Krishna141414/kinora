import { YOUTUBE_ID } from '../types/ids';
import type { Moment } from '../types/index';
import { escapeInline, escapeMarkdown } from './escape';
import { shortClock } from './txt';

/** Preview text with its query-word ranges in bold; ranges from a Pack are untrusted, so checked. */
function highlighted({ text, highlights }: Moment['preview']): string {
  let out = '';
  let at = 0;
  for (const [a, b] of [...highlights].sort((x, y) => x[0] - y[0])) {
    if (a < at || b <= a || b > text.length) continue;
    out += `${escapeInline(text.slice(at, a))}**${escapeInline(text.slice(a, b))}**`;
    at = b;
  }
  return (out + escapeInline(text.slice(at))).trim();
}

/**
 * PRD F-25 revision sheet as Markdown: the topic, then every moment with time, depth label and
 * what was said (query words in bold). YouTube times link to `youtu.be/<id>?t=<s>`; screenshots
 * are added by the UI.
 * @example toRevisionMarkdown({ title: 'DBMS', query: 'joins', moments, youtubeId: 'dQw4w9WgXcQ' })
 */
export function toRevisionMarkdown(o: {
  title: string;
  query: string;
  moments: readonly Moment[];
  youtubeId?: string;
}): string {
  const yt = o.youtubeId && YOUTUBE_ID.test(o.youtubeId) ? o.youtubeId : null;
  const lines = [`# ${escapeMarkdown(o.title)}`, '', `**Topic:** ${escapeMarkdown(o.query)}`, ''];
  if (!o.moments.length) lines.push('No moments found for this topic.');
  o.moments.forEach((m, i) => {
    const sec = Math.max(0, Math.floor(m.jumpAt));
    const time = yt ? `[${shortClock(sec)}](https://youtu.be/${yt}?t=${sec})` : shortClock(sec);
    const label = m.depth ? ` · ${m.depth}` : '';
    lines.push(`${i + 1}. ${time}${label} — ${highlighted(m.preview)}`);
  });
  return lines.join('\n') + '\n';
}
