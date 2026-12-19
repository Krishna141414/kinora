// X1 numbers table from the private run files (evals/private/spikes/extension/). Prints Markdown
// for docs/spike-results.md: numbers only, never caption text.
// Usage: node scripts/lab/x1-summary.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(import.meta.dirname, '..', '..', 'evals', 'private', 'spikes', 'extension');
const lectures = JSON.parse(readFileSync(join(import.meta.dirname, 'x1-lectures.json'), 'utf8'));
const files = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort(); // ISO names: last = newest
const load = (f) => JSON.parse(readFileSync(join(DIR, f), 'utf8'));

/** Newest automated x1 run per video (without a tlang param). */
const auto = new Map();
for (const f of files.filter((f) => f.startsWith('x1-') && !/^x1-(spa|e1|button)-/.test(f))) {
  const r = load(f);
  if (r.params?.tlang || !r.result) continue;
  auto.set(r.video, r.result);
}
/** Newest manual run per video, across Krishna's saved files. */
const manual = new Map();
for (const f of files.filter((f) => f.startsWith('x1-manual-'))) for (const run of load(f).runs) manual.set(run.videoId, run);

const pct = (x) => (x == null ? '' : `${Math.round(x * 100)}`);
const mmss = (ms) => (ms == null ? '' : `${(ms / 1000).toFixed(1)} s`);
/** Right track = the spoken language when the video offers it; otherwise any track is the best on offer. */
function pickedRight(r, spoken) {
  if (!r?.picked) return '';
  const offers = (r.tracksOffered ?? []).some((t) => t.languageCode.split('-')[0] === spoken);
  return !offers || r.picked.languageCode.split('-')[0] === spoken ? 'yes' : 'no';
}
const row = (l, where, method, r) =>
  `| ${l.n} | \`${l.id}\` | ${where} ${method} | ${r ? (r.ok ? '✅' : '❌') : '—'} | ${mmss(r?.msToText)} | ${r?.cues ?? ''} | ${r?.cuesPerMin ?? ''} | ${r?.picked ? `${r.picked.kind}:${r.picked.languageCode}` : ''} | ${pickedRight(r, l.spoken)} | ${pct(r?.devanagariShare)} | ${r?.chapters ?? ''} | ${r && !r.ok ? String(r.error).split('\n')[0].slice(0, 60) : ''} |`;

const out = [
  '| # | video | method | ok | time to text | cues | cues/min | track | right track? | Devanagari % | chapters | error |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|',
];
const rate = { 'lab player': [0, 0], 'lab panel': [0, 0], 'Krishna player': [0, 0], 'Krishna panel': [0, 0], 'either (Krishna)': [0, 0] };
const count = (k, ok) => {
  rate[k][0] += ok ? 1 : 0;
  rate[k][1] += 1;
};
for (const l of lectures) {
  const a = auto.get(l.id);
  const m = manual.get(l.id);
  // Chapters render lazily (count whichever read saw more); cues/min falls back to the player's duration.
  for (const r of [a, m]) {
    if (!r?.player || !r?.panel) continue;
    const ch = Math.max(r.player.chapters ?? 0, r.panel.chapters ?? 0);
    r.player.chapters = r.panel.chapters = ch;
    const dur = r.player.durationSec;
    if (dur && r.panel.ok && r.panel.cuesPerMin == null) r.panel.cuesPerMin = +(r.panel.cues / (dur / 60)).toFixed(1);
  }
  out.push(row(l, 'lab', 'player', a?.player), row(l, 'lab', 'panel', a?.panel));
  if (a) {
    count('lab player', a.player?.ok);
    count('lab panel', a.panel?.ok);
  }
  if (m) {
    out.push(row(l, 'Krishna', 'player', m.player), row(l, 'Krishna', 'panel', m.panel));
    count('Krishna player', m.player?.ok);
    count('Krishna panel', m.panel?.ok);
    count('either (Krishna)', m.player?.ok || m.panel?.ok);
  }
}
const noCaptions = lectures.filter((l) => l.covers.startsWith('no captions')).length;
out.push('', '| Success rate | ok / runs |', '|---|---|');
for (const [k, [ok, n]] of Object.entries(rate)) if (n) out.push(`| ${k} | ${ok} / ${n} |`);
out.push('', `(${noCaptions} lectures have no captions at all: both methods are expected to fail there; Listen mode covers them.)`);

// SPA, E1 and auto-translate (newest run of each).
const newest = (prefix, video) => files.filter((f) => f.startsWith(prefix) && (!video || f.includes(video))).map(load).at(-1);
const spa = newest('x1-spa-')?.result;
if (spa) {
  out.push('', '| SPA step | arrived | ms | ok | cues | wrong video |', '|---|---|---|---|---|---|');
  for (const s of spa.steps) out.push(`| \`${s.videoId}\` | ${s.nav.arrived ? 'yes' : 'no'} | ${s.nav.ms} | ${s.ok ? '✅' : '❌'} | ${s.cues ?? ''} | ${s.wrongVideo ? '**yes**' : 'no'} |`);
  out.push(`\nLate responses for another video dropped by the hook: ${spa.dropped.dropped}.`);
}
const e1 = files.filter((f) => f.startsWith('x1-e1-')).map(load);
if (e1.length) {
  out.push('', '| E1 (plain request to the caption URL) | status | body bytes |', '|---|---|---|');
  for (const r of e1) out.push(`| \`${r.video}\` | ${r.result?.status ?? r.error ?? ''} | ${r.result?.bodyLength ?? ''} |`);
}
const tr = files.filter((f) => f.startsWith('x1-')).map(load).filter((r) => r.params?.tlang);
if (tr.length) {
  out.push('', '| Auto-translate | asked | response tagged as translation | track choice unchanged |', '|---|---|---|---|');
  for (const r of tr) {
    const t = r.result?.player?.translated;
    out.push(`| \`${r.video}\` | ${r.params.tlang} | ${t?.arrived ? `yes (tlang=${t.info?.tlang})` : 'no response'} | ${t ? (t.pickUnchanged ? 'yes' : '**no**') : ''} |`);
  }
}
console.log(out.join('\n'));
