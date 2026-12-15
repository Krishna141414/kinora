'use client';
// Dev-only spike lab (BUILD_PROMPT Phase 1). `page.lab.tsx` is a route only in `next dev`
// (next.config pageExtensions), so it never reaches the production export.
import { useEffect, useRef, useState } from 'react';
import { lab, labDone, labEvent, labFail } from './bridge';
import { getAdapterReport, looksIntegrated, type AdapterReport } from './gpu';
import { spikes } from './spikes';

export default function LabPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [spike, setSpike] = useState('');
  const [adapter, setAdapter] = useState<AdapterReport | null | undefined>(undefined);
  const [status, setStatus] = useState('idle');

  useEffect(() => {
    const id = new URLSearchParams(location.search).get('spike') ?? '';
    void getAdapterReport().then((a) => {
      Object.assign(lab(), { adapter: a, tipShown: looksIntegrated(a) });
      setSpike(id);
      setAdapter(a);
    });
    window.__labStart = (params) => {
      const load = spikes[id];
      if (!load) return labFail(new Error(`Unknown spike "${id}"`));
      lab().status = 'running';
      setStatus('running');
      void run(load, fileRef.current?.files?.[0] ?? null, params).then(() =>
        setStatus(lab().status),
      );
    };
  }, []);

  return (
    <main className="p-6 font-mono text-sm">
      <h1 className="mb-4 text-lg">Kinora lab · spike {spike || '(none)'}</h1>
      {adapter !== undefined && (
        <p>
          GPU:{' '}
          {adapter
            ? `${adapter.vendor} ${adapter.architecture} ${adapter.description}`
            : 'no WebGPU'}
          {adapter && ` · shader-f16: ${adapter.shaderF16}`}
        </p>
      )}
      {looksIntegrated(adapter ?? null) && (
        <p role="alert">
          This browser is using the integrated GPU. On a laptop with a dedicated GPU, open Windows
          Settings → Display → Graphics, set your browser to High performance, and restart it.
        </p>
      )}
      <label className="mt-4 block">
        Clip <input ref={fileRef} type="file" data-lab="clip" />
      </label>
      <p className="mt-4">Status: {status}</p>
    </main>
  );
}

async function run(
  load: () => Promise<
    (ctx: { file: File | null; params: Record<string, unknown> }) => Promise<unknown>
  >,
  file: File | null,
  params: Record<string, unknown>,
) {
  // Keep the screen (and so the laptop) awake during long unattended runs.
  const lock = await navigator.wakeLock?.request('screen').catch(() => null);
  try {
    labEvent('start', { file: file?.name ?? null, size: file?.size ?? null });
    const result = await (await load())({ file, params });
    labDone(result);
  } catch (err) {
    labFail(err);
  } finally {
    await lock?.release();
  }
}
