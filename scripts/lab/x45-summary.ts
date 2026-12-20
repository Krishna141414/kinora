// X4 (Listen mode) and X5 (frames) numbers from the private run files. Prints Markdown tables for
// docs/spike-results.md: numbers only, never caption or heard text.
// Usage: npx tsx scripts/lab/x45-summary.ts
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { wordErrorRate } from '../../apps/web/app/lab/metrics/wer';
import { parsePanelRows, parseSrt } from '../../packages/core/src/parse/index';

const DIR = join(import.meta.dirname, '..', '..', 'evals', 'private', 'spikes', 'extension');
const files = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort();
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- private run files, read loosely
const load = (f: string): any => JSON.parse(readFileSync(join(DIR, f), 'utf8'));
const CORES = 24; // logical processors on this laptop

const CLIPS = 'D:\\kinora-test-clips';

/** What was really said, for WER: a local clip's .srt, or the lecture's transcript panel from the newest X1 run. */
function reference(video: string, local: string | null) {
  if (local) {
    const srt = join(CLIPS, local.replace(/\.\w+$/, '.srt'));
    const parsed = existsSync(srt) ? parseSrt(readFileSync(srt, 'utf8')) : null;
    return parsed?.ok ? parsed.value : null;
  }
  const f = files.filter((x) => x.startsWith(`x1-${video}-`)).at(-1);
  const rows = f ? load(f).result?.panel?.privateText : null;
  if (!rows) return null;
  const parsed = parsePanelRows(JSON.parse(rows));
  return parsed.ok ? parsed.value : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function usage(r: any) {
  const mem = r.memSamples?.filter((m: { cpuSec?: number }) => typeof m.cpuSec === 'number') ?? [];
  const cpuPct = mem.length > 1 ? (100 * (mem.at(-1).cpuSec - mem[0].cpuSec)) / ((mem.at(-1).t - mem[0].t) / 1000) / CORES : null;
  const util = (r.gpuSamples ?? []).map((g: { util: number }) => g.util);
  const temp = (r.gpuSamples ?? []).map((g: { tempC?: number }) => g.tempC ?? 0);
  return {
    cpu: cpuPct === null ? '' : `${cpuPct.toFixed(0)} % (${((cpuPct * CORES) / 100).toFixed(1)} cores)`,
    gpu: util.length ? `${Math.round(util.reduce((a: number, b: number) => a + b, 0) / util.length)} / ${Math.max(...util)} %` : '',
    temp: temp.length ? `${Math.max(...temp)} °C` : '',
    gpuMiB: r.gpuPeakMiB ?? '',
  };
}

type Load = { laptopCpuPct: number; droppedFrames: number; totalFrames: number };
/** "video alone → video + Kinora" for one load number; runs from before 2026-12-20 have none. */
const before = (l: { idle: Load | null; working: Load | null } | undefined, show: (x: Load) => string) =>
  l?.working ? `${l.idle ? show(l.idle) : '–'} → ${show(l.working)}` : '';

const x4 = ['| video | model · device | rate | min | RTF | lag max / last (s) | audible | WER vs captions | dropped pieces | Chrome CPU | GPU util avg/max | GPU temp max | laptop CPU alone → working | dropped frames alone → working | errors |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
for (const f of files.filter((x) => x.startsWith('x4-'))) {
  const r = load(f);
  r.video = r.local ?? r.video;
  const x = r.result;
  if (!x) {
    x4.push(`| \`${r.video}\` | | | | | | | | | | | | | | ${String(r.error ?? 'no result').split('\n')[0]} |`);
    continue;
  }
  if (!x.streamIdOk) {
    x4.push(`| \`${r.video}\` | | | | | | | | | | | | | | stream id: ${String(x.streamIdError).slice(0, 80)} |`);
    continue;
  }
  const ref = reference(r.video, r.local ?? null);
  let wer = '';
  if (ref && x.heard?.length) {
    const inHeard = (t: number) => x.heard.some((h: { start: number; end: number }) => t >= h.start && t <= h.end);
    const refText = ref.filter((c) => inHeard((c.start + c.end) / 2)).map((c) => c.text).join(' ');
    wer = refText ? wordErrorRate(refText, x.heard.map((h: { text: string }) => h.text).join(' ')).toFixed(2) : '';
  }
  const u = usage(r);
  x4.push(`| \`${r.video}\` | ${x.model} · ${x.device} ${x.dtype} | ${x.rate}× | ${x.minutes} | ${x.rtf?.toFixed(2) ?? ''} | ${x.lagSec.max?.toFixed(0) ?? ''} / ${x.lagSec.last?.toFixed(0) ?? ''} | ${x.audibleShare === null ? '' : `${Math.round(x.audibleShare * 100)} %`} | ${wer} | ${x.droppedPieces.length} | ${u.cpu} | ${u.gpu} | ${u.temp} | ${before(x.load, (l) => `${l.laptopCpuPct} %`)} | ${before(x.load, (l) => `${l.droppedFrames}/${l.totalFrames}`)} | ${x.errors.length ? x.errors[0].slice(0, 60) : ''} |`);
}

const x5 = ['| video | source | quality | every | SigLIP | frames seen / kept / black / tainted | OCR readable | OCR ms | SigLIP ms | dropped / total frames | our main-thread ms | long tasks (max ms) | other window > 50 ms frames | Chrome CPU | GPU util avg/max | GPU temp max |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
for (const f of files.filter((x) => x.startsWith('x5-'))) {
  const r = load(f);
  r.video = r.local ?? r.video;
  const x = r.result;
  if (!x) {
    x5.push(`| \`${r.video}\` | ${r.params?.source ?? ''} | ${r.params?.quality ?? ''} | | | ${String(r.error ?? 'no result').split('\n')[0].slice(0, 80)} | | | | | | | | | | |`);
    continue;
  }
  const c = x.canvasStats;
  const rep = x.report;
  const u = usage(r);
  const seen = c ? `${c.ticks} / ${rep.kept} / ${c.black} / ${c.tainted}` : `${rep.framesSeen} / ${rep.kept} / ${rep.black} / –`;
  x5.push(`| \`${r.video}\` | ${x.source} | ${x.quality} (${c?.height ?? x.capture?.height ?? '?'}p) | ${x.everySec} s | ${x.siglip} | ${seen} | ${rep.ocrReadablePct ?? ''} % | ${rep.ocrMsPerFrame ?? ''} | ${rep.siglipMsPerFrame ?? ''} | ${x.droppedFramesDelta ?? ''} / ${x.totalFramesDelta ?? ''} | ${c ? Math.round(c.ms) : ''} | ${x.longTasksDelta} (${x.longTaskMaxMs}) | ${x.otherWindow.over50} / ${x.otherWindow.frames} | ${u.cpu} | ${u.gpu} | ${u.temp} |`);
}

console.log('### X4\n' + x4.join('\n') + '\n\n### X5\n' + x5.join('\n'));
