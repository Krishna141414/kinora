// The offscreen document: where models, Listen mode and frame work run (ARCHITECTURE §11.1).
import { getAdapterReport } from '@lab-web/gpu';
import type { AsrRequest } from '@lab-web/spikes/asr.worker';
import { toVideoTime, type Stamp } from '../../lib/listen/heard';
import { channelServe } from '../../lab/channel';
import { captureFrames, framesReport, initFrames, onJpeg } from '../../lab/frames';
import { addStamp, listenState, startListen, stopListen } from '../../lab/listen';
import { embedTexts, netStats, transcribe } from '../../lab/models';
import { serve } from '../../lab/rpc';

// A long job that must outlive the panel (X2 panel-close check): its log is read back by polling.
const job = { started: 0, done: false, events: [] as { wallMs: number; type: string; i?: number; n?: number }[], result: null as unknown, error: null as string | null };
const stamps: Stamp[] = [];
let capture: { stream: MediaStream; abort: AbortController } | null = null;
const now = () => performance.timeOrigin + performance.now();

serve('off:', {
  'off:adapter': async () => ({ adapter: await getAdapterReport(), crossOriginIsolated: self.crossOriginIsolated }),
  'off:job': async () => ({ ...job, events: job.events.slice(-500) }),
  // From the YouTube content script every 250 ms while Listen mode or frame capture runs.
  'off:stamp': async (m) => {
    const s = m as unknown as Stamp;
    stamps.push(s);
    addStamp(s);
    return null;
  },
  'off:frame': async (m) => {
    await onJpeg(String(m.dataUrl), Number(m.t));
    return null;
  },
  // Background, before a new capture: stop a Listen or frame capture nobody will stop any more.
  'off:capture-release': async () => {
    capture?.abort.abort();
    capture?.stream.getTracks().forEach((t) => t.stop());
    capture = null;
    if (listenState().on) await stopListen();
    return null;
  },
  'off:listen': async () => {
    const s = listenState();
    return { on: s.on, stamps: s.stamps, pieces: s.pieces.length, done: s.pieces.filter((p) => p.doneAt).length, heard: s.heard.length, errors: s.errors };
  },
});

channelServe({
  asr: async (req: AsrRequest) => ({ ...(await transcribe(req)), crossOriginIsolated: self.crossOriginIsolated }),
  embed: async (params: Record<string, unknown>) => ({ ...(await embedTexts(params)), crossOriginIsolated: self.crossOriginIsolated, ...netStats() }),
  'asr-job': async (req: AsrRequest) => {
    Object.assign(job, { started: Date.now(), done: false, events: [], result: null, error: null });
    void transcribe(req, (type, d) => job.events.push({ wallMs: Date.now(), type, i: d.i as number, n: d.n as number })).then(
      (r) => Object.assign(job, { done: true, result: { loadMs: r.loadMs, inferMs: r.inferMs, segments: r.segments?.length } }),
      (e: unknown) => Object.assign(job, { done: true, error: String(e) }),
    );
    return { started: job.started };
  },
  'listen-start': async (o: Parameters<typeof startListen>[0]) => {
    const { started } = await startListen(o);
    return { started };
  },
  'listen-stop': async () => stopListen(),
  'frames-init': async (o: Parameters<typeof initFrames>[0]) => initFrames(o),
  'capture-start': async (o: { streamId: string; everySec: number }) => {
    const media = { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: o.streamId } };
    const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: media } as MediaStreamConstraints);
    capture = { stream, abort: new AbortController() };
    const track = stream.getVideoTracks()[0]!;
    void captureFrames(track, o.everySec, () => toVideoTime(now(), stamps), capture.abort.signal);
    return { width: track.getSettings().width, height: track.getSettings().height };
  },
  'frames-report': async (o: { queries: string[] }) => {
    capture?.abort.abort();
    capture?.stream.getTracks().forEach((t) => t.stop());
    capture = null;
    return framesReport(o.queries);
  },
});
