// Krishna's one manual session in their own Chrome (2026-12-20): everything only the real YouTube and a
// real click can show. One step at a time; every step is saved to the folder they pick (evals/private)
// and to this extension's IndexedDB, so closing the panel (one of the checks) loses nothing.
import Dexie, { type Table } from 'dexie';
import type { Cue } from '@kinora/core';
import { getAdapterReport } from '@lab-web/gpu';
import { buildSearch } from './search';
import { type PlayerState, playsPast, spikes, toTab } from './spikes';

// File System Access (Chromium only; not in TypeScript's DOM lib).
type Dir = FileSystemDirectoryHandle & { requestPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>; queryPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState> };
type Result = { at: string; minutes: number; skipped?: true; summary?: string; answer?: string; data?: unknown };
type Session = { key: 'now'; startedAt: string; step: number; results: Record<string, Result>; dir?: Dir };
const db = new Dexie('kinora-lab-session') as Dexie & { session: Table<Session, string> };
db.version(1).stores({ session: 'key' });

type Outcome = { summary: string; data?: unknown };
type Ui = { say: (text: string) => void; choose: (labels: string[]) => Promise<number>; show: (title: string, text: string) => void };
type Step = { id: string; title: string; min: number; how: string[]; go?: string; run?: (ui: Ui) => Promise<Outcome>; ask?: { q: string; answers: string[] } };

const CAPTION_VIDEOS: [string, string][] = [
  ['zWg7U0OEAoE', 'English, captions written by a person'],
  ['prx1psByp7U', 'English, automatic captions'],
  ['qHJjMvHLJdg', 'Hindi, automatic captions'],
  ['XaXsJJh-Q5Y', 'no captions (a failure here is the right answer)'],
  ['yE6tIle64tU', '4 hours, Hinglish'],
  ['1HuD2ryeOLg', 'live recording, English'],
  ['NlgZy30Dv9A', 'Hindi speech, English captions'],
  ['eAN5rFF53dA', '21 caption languages'],
  ['81ymPYEtFOw', 'Bengali and Hindi automatic captions'],
  ['klwW5v4QTJo', 'live recording, Hindi'],
];
const ENGLISH = 'zWg7U0OEAoE';
const HINGLISH = 'yE6tIle64tU';
const CODE = 'h5Gc1n8ZuU8';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e)).split('\n')[0]!;

async function watchTab(): Promise<number> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true, url: 'https://www.youtube.com/*' });
  const any = tab ?? (await browser.tabs.query({ url: 'https://www.youtube.com/*' }))[0];
  if (any?.id === undefined) throw new Error('No YouTube tab found. Open youtube.com in this window and try again.');
  return any.id;
}

/** Opens a lecture in the YouTube tab (one click by Krishna each) and waits until our script answers there. */
async function openVideo(videoId: string): Promise<number> {
  const tab = await watchTab();
  const onIt = async () => (await toTab<{ videoId: string | null }>(tab, { type: 'cs:geom' })).videoId === videoId;
  if (!(await onIt().catch(() => false))) await browser.tabs.update(tab, { url: `https://www.youtube.com/watch?v=${videoId}` });
  const end = performance.now() + 60_000;
  while (!(await onIt().catch(() => false))) {
    if (performance.now() > end) throw new Error('The lecture page did not open within a minute.');
    await sleep(500);
  }
  return tab;
}

type Listen = { streamIdOk: boolean; streamIdError?: string; heard: { start: number; end: number; text: string }[]; errors: string[]; audibleShare: number | null; audibleAfterStop: { audible: boolean | null; player: PlayerState }; load: unknown; frames: unknown };
/** Must be called straight from the click: Chrome only shows the permission prompt for a user gesture. */
async function listen(ui: Ui, videoId: string, p: Record<string, unknown>): Promise<Outcome> {
  const had = await Promise.race([browser.permissions.contains({ permissions: ['tabCapture'] }), sleep(300).then(() => false)]);
  const granted = await browser.permissions.request({ permissions: ['tabCapture'] });
  if (!granted) throw new Error('Permission was not given, so Listen cannot start. Try again and choose Allow.');
  await openVideo(videoId);
  ui.say('Listening. Keep the video playing; you should hear it all the time.');
  const r = (await spikes.x4!({ model: 'swift', device: 'webgpu', dtype: 'fp32', ...p })) as Listen;
  const data = { promptWasNeeded: !had, ...r };
  if (!r.streamIdOk) {
    if (/not been invoked/.test(r.streamIdError ?? '')) throw Object.assign(new Error('Chrome wants the toolbar icon first. Click the Kinora icon in the toolbar (open the panel again if it closes), then try again.'), { data });
    throw Object.assign(new Error(`Listen did not start: ${r.streamIdError}`), { data });
  }
  ui.show('What Kinora heard', r.heard.map((h) => h.text).join(' ') || '(nothing)');
  return { summary: `${r.heard.length} pieces heard · sound on ${Math.round((r.audibleShare ?? 0) * 100)} % of the time · after stopping the tab is ${r.audibleAfterStop.audible ? 'still playing sound' : 'silent'}`, data };
}

type Read = { ok?: boolean; cues?: number; error?: string; signedIn?: boolean };
const readLine = (r: Read) => (r.ok ? `ok, ${r.cues} lines` : `failed (${r.error})`);

const STEPS: Step[] = [
  {
    id: 'shortcut', title: 'Open the panel with the keyboard', min: 1,
    how: ['You opened this panel with the toolbar icon, so the icon works.', 'Close this panel with its X.', 'Click once on the YouTube page, then press Alt+Shift+K.', 'The panel should open again at this same step. Then answer.'],
    ask: { q: 'Did Alt+Shift+K open the panel?', answers: ['Yes', 'No'] },
  },
  {
    id: 'not-on-other-pages', title: 'The panel stays off other pages', min: 1,
    how: ['Click the YouTube logo to go to the home page. This panel should close.', 'Click the Kinora icon there. Nothing should open.', 'Go back to the lecture (Alt+Left arrow) and click the icon to return here.'],
    ask: { q: 'Was the panel closed on the home page?', answers: ['Yes', 'No, it stayed or opened there'] },
  },
  ...CAPTION_VIDEOS.map(([id, what], i): Step => ({
    id: `captions-${id}`, title: `Captions, video ${i + 1} of ${CAPTION_VIDEOS.length}`, min: 1,
    how: [`Video: ${what}.`, 'Click the button. If an ad plays, press Skip when you can.', "Don't touch the page while it reads. Captions may flash on and off."],
    go: 'Open the video and read its captions',
    run: async (ui) => {
      const tab = await openVideo(id);
      ui.say('Reading the captions the player loads (waits for ads)…');
      const player = await toTab<Read>(tab, { type: 'cs:x1', method: 'player' }).catch((e: unknown): Read => ({ ok: false, error: errorText(e) }));
      ui.say('Reading the transcript panel…');
      const panel = await toTab<Read>(tab, { type: 'cs:x1', method: 'panel' }).catch((e: unknown): Read => ({ ok: false, error: errorText(e) }));
      const pageLoad = await toTab(tab, { type: 'cs:load' }).catch((e: unknown) => ({ error: errorText(e) }));
      return { summary: `Player: ${readLine(player)} · transcript panel: ${readLine(panel)}`, data: { videoId: id, player, panel, pageLoad } };
    },
  })),
  {
    id: 'page-load', title: 'Does YouTube still open quickly?', min: 1,
    how: ['Think of the ten lectures that just opened. Kinora measured each one; this asks how it felt.', 'If you are not sure, click any video on the page and see.'],
    ask: { q: 'Did the YouTube pages open as fast as usual?', answers: ['Yes, as usual', 'A little slower', 'Clearly slower'] },
  },
  {
    id: 'jump', title: 'Jump to a moment', min: 3,
    how: ['Click the button, then click a moment three times when asked.', 'Watch the video: it should jump and keep playing from there.'],
    go: 'Open the lecture and find moments',
    run: async (ui) => {
      const tab = await openVideo(ENGLISH);
      await toTab(tab, { type: 'cs:pause', pause: false });
      ui.say('Reading captions and searching for "time complexity"…');
      const cap = await toTab<{ videoId: string; cues: Cue[] }>(tab, { type: 'cs:cues' });
      const moments = buildSearch(cap.videoId, cap.cues).search('time complexity').moments.slice(0, 6);
      if (!moments.length) throw new Error('The search found no moments in this lecture.');
      const jumps = [];
      for (let n = 1; n <= 3; n++) {
        ui.say(`Jump ${n} of 3: click a moment.`);
        const m = moments[await ui.choose(moments.map((x) => `${Math.floor(x.jumpAt / 60)}:${String(Math.floor(x.jumpAt % 60)).padStart(2, '0')}`))]!;
        ui.say(`Jump ${n} of 3: checking that it plays on…`);
        const seek = await toTab(tab, { type: 'cs:seek', sec: m.jumpAt });
        jumps.push({ jumpAt: m.jumpAt, seek, plays: await playsPast(tab, m.jumpAt + 5, 90_000) });
      }
      return { summary: `${jumps.filter((j) => j.plays.ok).length} of 3 jumps played on for 5 seconds`, data: { jumps } };
    },
    ask: { q: 'Did the video jump and keep playing each time?', answers: ['Yes', 'No'] },
  },
  {
    id: 'listen-english', title: 'Listen mode, English lecture', min: 4,
    how: ['Click the Kinora toolbar icon once while the lecture is open (open the panel again if it closes).', 'Then click the button. Chrome asks for a permission: read it and choose Allow.', 'Kinora listens for 2 minutes. Keep listening for a few seconds after it stops.'],
    go: 'Start listening',
    run: (ui) => listen(ui, ENGLISH, { minutes: 2, startSec: 600 }),
    ask: { q: 'After it stopped, could you still hear the lecture?', answers: ['Yes', 'No, it went silent', 'No, the video had stopped'] },
  },
  {
    id: 'listen-english-text', title: 'Is the English text right?', min: 1,
    how: ['Compare "What Kinora heard" below with what the teacher said.'],
    ask: { q: 'How good is the text?', answers: ['Good: I could find what I need', 'OK: some words wrong', 'Bad: not usable'] },
  },
  {
    id: 'listen-hinglish', title: 'Listen mode and screen reading together, Hinglish lecture', min: 5,
    how: ['First the video plays alone for 45 seconds, then Kinora listens and reads the screen for 2 minutes.', 'Click the toolbar icon first if you are asked to.', 'Meanwhile scroll this page, open another tab for a moment, and come back.'],
    go: 'Start',
    run: (ui) => listen(ui, HINGLISH, { minutes: 2, startSec: 2400, baselineSec: 45, frames: true }),
    ask: { q: 'How did the laptop feel while Kinora worked?', answers: ['Normal', 'A little slow or the fan got loud', 'Too slow to use'] },
  },
  {
    id: 'listen-hinglish-text', title: 'Is the Hinglish text right?', min: 1,
    how: ['Compare "What Kinora heard" below with what the teacher said.'],
    ask: { q: 'How good is the text?', answers: ['Good: I could find what I need', 'OK: some words wrong', 'Bad: not usable'] },
  },
  {
    id: 'frames', title: 'Reading the screen at four video qualities', min: 4,
    how: ['Click the button and let the lecture play. The quality changes by itself (360p to 1080p).'],
    go: 'Start',
    run: async (ui) => {
      await openVideo(CODE);
      const runs = [];
      for (const [quality, name] of [['medium', '360p'], ['large', '480p'], ['hd720', '720p'], ['hd1080', '1080p']]) {
        ui.say(`Reading the screen at ${name}…`);
        runs.push({ name, ...((await spikes.x5!({ source: 'canvas', quality, minutes: 0.5, siglip: 'off', jank: false, startSec: 1800 })) as { canvasStats: { height: number; ticks: number; black: number; tainted: number }; report: { ocrReadablePct: number | null } }) });
      }
      return { summary: runs.map((r) => `${r.name}: got ${r.canvasStats.height}p, text readable ${r.report.ocrReadablePct ?? '–'} %`).join(' · '), data: { videoId: CODE, runs } };
    },
  },
  {
    id: 'film', title: 'A protected film', min: 2,
    how: ['Open a full film from "Movies & TV" on YouTube that you can play without paying (a trailer does not count).', 'Start it, then come back here and click the button.', 'If none is free for you, click Skip. Please do not buy one for this.'],
    go: 'Check this film',
    run: async (ui) => {
      ui.say('Checking for 20 seconds. The film should keep playing normally.');
      const r = (await spikes.x5!({ source: 'canvas', quality: 'auto', minutes: 1 / 3, siglip: 'off', jank: false })) as { canvasStats: { ticks: number; black: number; tainted: number } };
      const c = r.canvasStats;
      return { summary: `${c.ticks} frames tried: ${c.black} black, ${c.tainted} blocked`, data: r };
    },
    ask: { q: 'Did the film keep playing normally?', answers: ['Yes', 'No'] },
  },
];

export const totalMinutes = STEPS.reduce((a, s) => a + s.min, 0);

export async function mountSession(root: HTMLElement): Promise<void> {
  let s: Session = (await db.session.get('now')) ?? { key: 'now', startedAt: new Date().toISOString(), step: 0, results: {} };
  let saveProblem = '';

  /** IndexedDB first (always works), then the file in evals/private/spikes/extension. */
  async function save(gesture = false): Promise<void> {
    await db.session.put(s);
    saveProblem = '';
    if (!s.dir) return;
    try {
      if (s.dir.queryPermission && (await s.dir.queryPermission({ mode: 'readwrite' })) !== 'granted' && !(gesture && (await s.dir.requestPermission!({ mode: 'readwrite' })) === 'granted'))
        throw new Error('Chrome needs your OK again to write to the folder');
      const out = await (await s.dir.getDirectoryHandle('spikes', { create: true })).getDirectoryHandle('extension', { create: true });
      const w = await (await out.getFileHandle(`manual-session-${s.startedAt.replace(/[:.]/g, '-')}.json`, { create: true })).createWritable();
      await w.write(JSON.stringify({ kind: 'manual-session', startedAt: s.startedAt, savedAt: new Date().toISOString(), userAgent: navigator.userAgent, adapter: await getAdapterReport(), stepsDone: s.step, stepsTotal: STEPS.length, results: s.results }, null, 1));
      await w.close();
    } catch (e) {
      saveProblem = errorText(e);
    }
  }

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = ''): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), { textContent: text });
  function button(text: string, onclick: () => void, main = false) {
    const b = Object.assign(el('button', text), { type: 'button', onclick });
    b.style.cssText = `display:block;width:100%;margin:8px 0;padding:10px;font:inherit;text-align:left;${main ? 'font-weight:600;' : ''}`;
    if (main) b.dataset.main = '1';
    return b;
  }
  const footer = () => {
    const f = el('div');
    f.style.cssText = 'margin-top:24px;border-top:1px solid;padding-top:8px';
    if (saveProblem) {
      f.append(Object.assign(el('p', `Not written to the folder yet: ${saveProblem}. Nothing is lost.`), { role: 'alert' }));
      f.append(button('Save to the folder now', () => void save(true).then(render)));
    } else if (s.dir) f.append(el('p', 'Saved after every step.'));
    return f;
  };

  function renderFolder() {
    root.replaceChildren(
      el('h1', 'Kinora test session'),
      el('p', `${STEPS.length} short steps, about ${totalMinutes} minutes. You can close the panel at any time and carry on later.`),
      el('p', 'First choose where the results go: D:\\projects\\Kinora\\evals\\private. Chrome then asks if it may save there: choose "Edit files" or "Allow".'),
      button('Choose the folder evals\\private', async () => {
        const w = window as unknown as { showDirectoryPicker: (o: object) => Promise<Dir>; __labDir?: () => Promise<Dir> };
        try {
          const dir = await (w.__labDir ? w.__labDir() : w.showDirectoryPicker({ id: 'kinora-private', mode: 'readwrite' }));
          if (!w.__labDir && dir.name !== 'private') return void alert(`That folder is called "${dir.name}". Please choose D:\\projects\\Kinora\\evals\\private.`);
          s.dir = dir;
          await save(true);
          render();
        } catch (e) {
          if (!(e instanceof DOMException && e.name === 'AbortError')) alert(errorText(e));
        }
      }, true),
    );
  }

  function render(): void {
    if (!s.dir) return renderFolder();
    const step = STEPS[s.step];
    if (!step) {
      root.replaceChildren(
        el('h1', 'All done. Thank you!'),
        el('p', 'Tell Claude: "session done". The results are in evals\\private.'),
        button('Start a new session (keeps the saved file)', () => {
          if (!confirm('Start again from step 1?')) return;
          s = { ...s, startedAt: new Date().toISOString(), step: 0, results: {} };
          void save().then(render);
        }),
        footer(),
      );
      return;
    }
    const left = STEPS.slice(s.step).reduce((a, x) => a + x.min, 0);
    const status = Object.assign(el('p'), { role: 'status' });
    const body = el('div');
    const t0 = Date.now();
    let outcome: Outcome | null = null;

    const finish = async (r: Partial<Result>) => {
      s.results[step.id] = { at: new Date().toISOString(), minutes: +((Date.now() - t0) / 60_000).toFixed(1), ...(outcome ? { summary: outcome.summary, data: outcome.data } : {}), ...r };
      s.step++;
      await save();
      render();
    };
    const askOrNext = () => {
      if (!step.ask) return body.replaceChildren(button('Next step', () => void finish({}), true));
      const q = el('p', step.ask.q);
      q.style.fontWeight = '600';
      body.replaceChildren(q, ...step.ask.answers.map((a, i) => button(a, () => void finish({ answer: a }), i === 0)));
    };
    const ui: Ui = {
      say: (text) => (status.textContent = text),
      choose: (labels) => new Promise((done) => body.replaceChildren(...labels.map((l, i) => button(l, () => (body.replaceChildren(), done(i)), i === 0)))),
      show: (title, text) => {
        heard = { title, text };
        showHeard();
      },
    };
    const heardBox = el('div');
    const showHeard = () => {
      if (heard) heardBox.replaceChildren(el('h2', heard.title), el('p', heard.text));
    };
    const start = () => {
      body.replaceChildren();
      ui.say('Working…');
      // `run` is called in the click itself, so it may ask for a permission.
      step.run!(ui).then(
        (o) => {
          outcome = o;
          ui.say(o.summary);
          askOrNext();
          retry();
        },
        (e: unknown) => {
          // Kept in the results even if the next try works: the failure is a finding too.
          (s.results[`${step.id}-failed-${Date.now()}`] = { at: new Date().toISOString(), minutes: 0, summary: errorText(e), data: (e as { data?: unknown }).data });
          void save();
          ui.say(`Did not work: ${errorText(e)}`);
          body.replaceChildren(button('Try again', start, true));
        },
      );
    };
    const retry = () => body.append(button('Do this step again', start));
    const how = el('ol');
    how.append(...step.how.map((h) => el('li', h)));
    root.replaceChildren(
      el('p', `Step ${s.step + 1} of ${STEPS.length} · about ${left} min left`),
      el('h1', step.title), how, status, body, heardBox,
      button('Skip this step', () => void finish({ skipped: true })),
      footer(),
    );
    if (/-text$/.test(step.id)) showHeard();
    if (step.run) body.replaceChildren(button(step.go!, start, true));
    else askOrNext();
    root.parentElement?.scrollTo(0, 0);
  }
  let heard: { title: string; text: string } | null = null;
  root.style.cssText = 'font:15px/1.5 system-ui;max-width:34rem;margin:auto;padding:8px;color-scheme:light dark';
  render();
}
