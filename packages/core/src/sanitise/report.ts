import { ERROR_CODES } from '../types/result';

/** Dropdown labels of `.github/ISSUE_TEMPLATE/bug_report.yml` (pinned by scripts/issue-form.test.mjs). */
export const REPORT_OPTIONS = {
  surface: ['Website', 'Chrome extension'],
  page: [
    'Landing page',
    'Library',
    'Processing',
    'Workspace (search / moments)',
    'YouTube mode',
    'Lecture Pack',
    'Settings',
    'Extension side panel',
    'YouTube overlay (dots / mini bar)',
    'Other',
  ],
  tier: ['Strong (Accurate mode)', 'Basic (Fast mode)', 'No WebGPU (slower mode)', "Don't know"],
  webgpu: ['Available', 'Not available', "Don't know"],
} as const;

export type ReportPage = (typeof REPORT_OPTIONS.page)[number];
export type ReportField =
  | 'surface'
  | 'version'
  | 'page'
  | 'browser'
  | 'os'
  | 'tier'
  | 'webgpu'
  | 'error'
  | 'what'
  | 'steps'
  | 'expected';

const SHORT = 200;
const LONG = 500;
const MEDIA_EXT =
  'mp4|mkv|webm|mov|avi|m4v|m4a|mp3|wav|aac|ogg|opus|flac|srt|vtt|txt|pdf|pptx?|docx?|kinora|json|zip|jpe?g|png|webp';

/** Order matters: links before paths (a URL has slashes), paths before file names. */
const RULES: [RegExp, string][] = [
  [/\b(?:https?|ftp|file|blob|data|chrome-extension|chrome):\S+/gi, '[link]'],
  [/\b(?:www\.|youtu\.be\/|(?:m\.)?youtube\.com\/)\S+/gi, '[link]'],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]'],
  [/(?<![\w])[A-Za-z]:[\\/][^\s"'<>|]*/g, '[path]'],
  [/\\\\[^\s"'<>|]+/g, '[path]'],
  [/(?<![\w.~/])(?:~|\.{1,2})?\/(?:[^\s/"'<>|]+\/)*[^\s/"'<>|]+/g, '[path]'],
  [new RegExp(`[^\\s/\\\\"'<>|]+\\.(?:${MEDIA_EXT})\\b`, 'gi'), '[file]'],
  [/"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|«[^»\n]*»|`[^`\n]*`/g, '[quote]'],
  [/(?<![\p{L}\p{N}])'[^'\n]+'(?![\p{L}\p{N}])/gu, '[quote]'],
  [/\bv=[\w-]{11}(?![\w-])/g, '[video]'],
];
/** Bare YouTube-id-shaped token: 11 of [A-Za-z0-9_-] with a digit and both cases. */
const BARE_ID = /(?<![\w-])[\w-]{11}(?![\w-])/g;
const looksLikeId = (t: string) => /\d/.test(t) && /[a-z]/.test(t) && /[A-Z]/.test(t);
// Control and bidi-override characters (keeps \n and \t for multi-line steps).
const CONTROL = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g;

/**
 * Strip what could identify the user's content from free text (SECURITY §6): links, emails, file
 * paths, media/transcript file names, quoted text, YouTube video ids, control characters.
 * @example scrubText('searched "joins" in C:\\v\\a.mp4', 500) // 'searched [quote] in [path]'
 */
export function scrubText(text: string, max: number): string {
  let s = text.normalize('NFC').replace(CONTROL, '');
  for (const [re, label] of RULES) s = s.replace(re, label);
  s = s.replace(BARE_ID, (t) => (looksLikeId(t) ? '[video]' : t));
  return Array.from(s.trim()).slice(0, max).join('');
}

const pick = <T extends string>(options: readonly T[], value: string | undefined, fallback: T): T =>
  options.find((o) => o === value) ?? fallback;

/**
 * Report a problem → issue-form fields (ids of bug_report.yml). Never takes transcripts, titles
 * or search text; free text the user typed is scrubbed anyway, the user sees it before sending.
 */
export function sanitiseReport(input: {
  surface: 'website' | 'extension';
  version: string;
  page: string;
  browser: string;
  os: string;
  tier?: 'accurate' | 'fast' | 'none' | undefined;
  webgpu?: boolean | undefined;
  errorCode?: string | undefined;
  what?: string | undefined;
  steps?: string | undefined;
  expected?: string | undefined;
}): Record<ReportField, string> {
  const tiers = {
    accurate: 'Strong (Accurate mode)',
    fast: 'Basic (Fast mode)',
    none: 'No WebGPU (slower mode)',
  } as const;
  return {
    surface: input.surface === 'extension' ? 'Chrome extension' : 'Website',
    version: /^\d{1,4}\.\d{1,4}\.\d{1,4}(?:-[0-9A-Za-z.-]{1,32})?$/.test(input.version)
      ? input.version
      : '',
    page: pick(REPORT_OPTIONS.page, input.page, 'Other'),
    browser: scrubText(input.browser, SHORT),
    os: scrubText(input.os, SHORT),
    tier: input.tier ? tiers[input.tier] : "Don't know",
    webgpu:
      input.webgpu === undefined ? "Don't know" : input.webgpu ? 'Available' : 'Not available',
    error: (ERROR_CODES as readonly string[]).includes(input.errorCode ?? '')
      ? input.errorCode!
      : '',
    what: scrubText(input.what ?? '', LONG),
    steps: scrubText(input.steps ?? '', LONG),
    expected: scrubText(input.expected ?? '', LONG),
  };
}
