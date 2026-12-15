// Spike A decode (main thread, lab only): the browser decodes and resamples to 16 kHz in one
// step. Production streams with Mediabunny in a worker instead (ARCHITECTURE §5.1, Spike B).

/** Mono 16 kHz samples of the whole file, or of [fromSec, toSec). */
export async function decodeToMono16k(
  file: File,
  range?: { fromSec: number; toSec: number },
): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, 16000, 16000);
  const buf = await ctx.decodeAudioData(await file.arrayBuffer());
  const from = Math.floor((range?.fromSec ?? 0) * 16000);
  const to = Math.min(buf.length, Math.floor((range?.toSec ?? Infinity) * 16000));
  const out = new Float32Array(to - from);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const ch = buf.getChannelData(c);
    for (let i = from; i < to; i++) out[i - from]! += ch[i]! / buf.numberOfChannels;
  }
  return out;
}
