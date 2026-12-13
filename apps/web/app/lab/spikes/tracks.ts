// Spike B step 3: which tracks are decodable, and how fast the audio streams (no ASR).
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny';
import { pickDecodableTracks, streamMono16k } from '../audio/stream';
import { labEvent } from '../bridge';
import type { SpikeContext } from './index';

export async function tracks({ file, params }: SpikeContext) {
  if (!file) throw new Error('tracks needs a clip');
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  const all = await input.getTracks();
  const picked = await pickDecodableTracks(input);
  const listed = await Promise.all(
    all.map(async (t) => ({
      id: t.id,
      type: t.type,
      codec: t.codec,
      canDecode: await t.canDecode(),
    })),
  );
  input.dispose();
  // Stream the first N seconds to time decode + downmix + resample with bounded memory.
  const sec = Number(params.streamSec ?? 600);
  const t0 = performance.now();
  let samples = 0;
  for await (const c of streamMono16k(file, 30, 0, sec)) {
    samples += c.samples.length;
    labEvent('chunk', { startSec: c.startSec, n: c.samples.length });
  }
  const streamMs = performance.now() - t0;
  return {
    tracks: listed,
    pickedAudio: picked.audio?.id ?? null,
    pickedVideo: picked.video?.id ?? null,
    streamedSec: samples / 16000,
    streamMs,
    msPerAudioMin: streamMs / (samples / 16000 / 60),
  };
}
