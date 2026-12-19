// Krishna's manual X1 half (2026-12-19): YouTube serves empty captions to the automated lab
// Chrome, so the player method is measured in his own Chrome. "Run X1" reads the video in front
// with both methods; runs stay in this extension's IndexedDB until "Save results file" writes them
// to the file he picks (evals/private/spikes/extension/). Nothing is sent anywhere.
import Dexie, { type EntityTable } from 'dexie';
import { getAdapterReport } from '@lab-web/gpu';
import { spikes, toTab, youtubeTab } from './spikes';

// File System Access (Chromium only; not in TypeScript's DOM lib).
type SavePicker = (o: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<FileSystemFileHandle>;
type Run = { id?: number; at: string; videoId: string; player?: unknown; panel?: unknown; listen?: unknown };
const db = new Dexie('kinora-lab-x1-manual') as Dexie & { runs: EntityTable<Run, 'id'> };
db.version(1).stores({ runs: '++id' });

const fail = (e: unknown) => ({ ok: false, error: e instanceof Error ? e.message : String(e) });
type Read = { videoId?: string; ok?: boolean; cues?: number; error?: string };

export function mountManualX1(root: HTMLElement): void {
  root.replaceChildren();
  const h = document.createElement('h1');
  h.textContent = 'Kinora lab: X1 manual run';
  const run = button('Run X1 on this video');
  const save = button('Save results file');
  const clear = button('Clear saved runs');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const count = document.createElement('p');
  const listen = button('Listen check (30 s)');
  root.append(h, run, status, count, save, clear, listen);

  // Task 11: the real tabCapture permission prompt, started from a click inside the side panel.
  listen.onclick = async () => {
    listen.disabled = true;
    try {
      // First thing in the click (user gesture): the optional permission.
      const granted = await browser.permissions.request({ permissions: ['tabCapture'] });
      if (!granted) {
        status.textContent = 'Permission not given: Listen check stopped.';
        return;
      }
      status.textContent = 'Listening for 30 s… keep the video playing; you should still hear it.';
      const r = (await spikes.x4!({ minutes: 0.5, model: 'swift', device: 'webgpu', dtype: 'fp32' })) as Record<string, unknown>;
      const videoId = await toTab<{ videoId: string | null }>(await youtubeTab(), { type: 'cs:geom' }).then((g) => g.videoId ?? 'unknown');
      await db.runs.add({ at: new Date().toISOString(), videoId, listen: { ...r, granted } });
      status.textContent = r.streamIdOk
        ? `Listen ok: ${String((r.heard as unknown[]).length)} stretches heard, audible ${Math.round(Number(r.audibleShare ?? 0) * 100)} %.`
        : `Listen failed to start: ${String(r.streamIdError)}`;
    } catch (e) {
      status.textContent = `Listen check failed: ${fail(e).error}`;
    } finally {
      listen.disabled = false;
      await refresh();
    }
  };

  const refresh = async () => {
    const runs = await db.runs.toArray();
    count.textContent = `${runs.length} run(s) saved: ${runs.map((r) => r.videoId).join(', ') || 'none yet'}`;
  };
  void refresh();

  run.onclick = async () => {
    run.disabled = true;
    try {
      status.textContent = 'Reading captions from the player (this can take up to a minute, ads included)…';
      const tab = await youtubeTab();
      const player = await toTab<Read>(tab, { type: 'cs:x1', method: 'player' }).catch(fail);
      status.textContent = 'Reading the transcript panel…';
      const panel = await toTab<Read>(tab, { type: 'cs:x1', method: 'panel' }).catch(fail);
      const videoId = ('videoId' in player && player.videoId) || ('videoId' in panel && panel.videoId) || 'unknown';
      await db.runs.add({ at: new Date().toISOString(), videoId, player, panel });
      status.textContent = `${videoId}: player ${verdict(player)} · panel ${verdict(panel)}`;
    } catch (e) {
      status.textContent = `Run failed: ${fail(e).error}`;
    } finally {
      run.disabled = false;
      await refresh();
    }
  };

  save.onclick = async () => {
    const runs = await db.runs.toArray();
    const file = {
      kind: 'x1-manual',
      savedAt: new Date().toISOString(),
      userAgent: navigator.userAgent,
      adapter: await getAdapterReport(),
      runs,
    };
    const name = `x1-manual-${file.savedAt.replace(/[:.]/g, '-')}.json`;
    const blob = new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' });
    try {
      const handle = await (window as unknown as { showSaveFilePicker: SavePicker }).showSaveFilePicker({ suggestedName: name, types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }] });
      const w = await handle.createWritable();
      await w.write(blob);
      await w.close();
      status.textContent = `Saved ${runs.length} run(s) to ${handle.name}.`;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      // No file picker here: a normal download (then move it into evals/private/spikes/extension/).
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      status.textContent = `Downloaded ${name}: move it from Downloads into evals/private/spikes/extension/.`;
    }
  };

  clear.onclick = async () => {
    if (!confirm('Delete the saved runs from this extension?')) return;
    await db.runs.clear();
    await refresh();
  };
}

function button(text: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.style.cssText = 'display:block;margin:8px 0;padding:6px 10px';
  return b;
}

function verdict(r: Read): string {
  return r.ok ? `ok (${r.cues ?? '?'} cues)` : `failed (${r.error ?? 'unknown'})`;
}
