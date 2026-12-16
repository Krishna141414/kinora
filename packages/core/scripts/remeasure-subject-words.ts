/**
 * Subject-word re-measure (Phase 2 step 12, local only). Runs the ported `postCorrect` rule
 * (strict + heard word ≥ 4 letters) over the Phase 1 transcripts in `evals/private/spikes/`
 * (gitignored, never committed) and prints counts plus `heard → term` pairs to the console only.
 * Two variants are measured next to it:
 *   plural   – a heard plural of the term counts as already correct ("cells" ↛ "cell"); ON in
 *              the app since 2026-12-16, so this column now equals the changes count
 *   two-word – a one-word term may also match two heard words within 1 edit ("photo receptor"); OFF
 * Run: npm run core:remeasure
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { postCorrect, singular, toPhoneticKey } from '../src/index';

const DIR = join(import.meta.dirname, '../../../evals/private/spikes');
const CONFIGS = ['apex-q4f16', 'swift-gpu32', 'swift-wasm'];
const SQL = ['GROUP BY', 'HAVING', 'COUNT', 'SUM', 'AVG', 'aggregate', 'SELECT', 'WHERE'];
const MEDICAL = [
  'retina',
  'photoreceptor',
  'cone',
  'rod',
  'fovea',
  'optic nerve',
  'LGN',
  'thalamus',
  'cortex',
  'ganglion cell',
];

type Run = { file: string; config: string; text: string; from?: number };

function runs(prefix: string): Run[] {
  let files: string[];
  try {
    files = readdirSync(DIR).filter((f) => f.startsWith(prefix) && f.endsWith('.json'));
  } catch {
    console.error(`No ${DIR}: this script needs the local Phase 1 spike data.`);
    process.exit(1);
  }
  return files.sort().flatMap((file) => {
    const j = JSON.parse(readFileSync(join(DIR, file), 'utf8'));
    const text: unknown = j.result?.text;
    return typeof text === 'string' && text && CONFIGS.includes(j.params?.config)
      ? [{ file, config: j.params.config, text, from: j.params?.fromSec }]
      : [];
  });
}

/** Latest run per config (and per slice start for pipeline runs). */
const latest = (rs: Run[]) => [
  ...new Map(rs.map((r) => [`${r.config}@${r.from ?? 0}`, r])).values(),
];

function editDistance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(
        prev[j]! + 1,
        cur[j - 1]! + 1,
        prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    prev = cur;
  }
  return prev[b.length]!;
}

const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '');

function measure(text: string, terms: string[]) {
  const words = text.split(/\s+/).filter(Boolean);
  const { changes } = postCorrect(words, terms);
  const pair = (c: { from: string; to: string }) => `${norm(c.from)} → ${c.to}`;
  // plural variant: drop changes whose heard words are the term's plural
  const plural = changes.filter(
    (c) => norm(c.from).split(' ').map(singular).join(' ') !== norm(c.to),
  );
  // two-word variant: extra matches of a one-word term (≥ 4 letters) against two heard words
  const twoWord: string[] = [];
  for (const t of terms.filter((t) => !t.includes(' ') && t.length >= 4)) {
    const key = toPhoneticKey(t);
    for (let i = 0; i + 1 < words.length; i++) {
      const cand = `${norm(words[i]!)} ${norm(words[i + 1]!)}`;
      if (cand.replace(' ', '') === norm(t)) continue;
      if (editDistance(toPhoneticKey(cand.replace(' ', '')), key) <= 1)
        twoWord.push(`${cand} → ${t}`);
    }
  }
  return { words: words.length, changes: changes.map(pair), plural: plural.length, twoWord };
}

const count = (xs: string[]) =>
  [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())]
    .map(([k, n]) => (n > 1 ? `${k} ×${n}` : k))
    .join('; ') || '—';

const corpora: [string, Run[], string[]][] = [
  ['GROUP BY (EN)', latest(runs('asr-GROUP_BY.mp4-')), SQL],
  ['GROUP BY HINGLISH', latest(runs('asr-GROUP_BY_HINGLISH.mp4-')), SQL],
  ['long-algo × SQL terms', latest(runs('asr-long-algo.mp4-')), SQL],
  ['long-algo × medical terms', latest(runs('asr-long-algo.mp4-')), MEDICAL],
  ['MIT 9.04 lec 1', latest(runs('pipeline-MIT9_04F13_lec01_300k.mp4-')), MEDICAL],
];

for (const [name, rs, terms] of corpora) {
  console.log(`\n## ${name}`);
  for (const r of rs) {
    const m = measure(r.text, terms);
    const slice = r.from === undefined ? '' : ` ${r.from / 60}–${r.from / 60 + 10} min`;
    console.log(
      `${r.config}${slice} (${m.words} words): changes ${m.changes.length} [${count(m.changes)}] · plural variant ${m.plural} · two-word extra ${m.twoWord.length} [${count(m.twoWord)}]`,
    );
  }
}
