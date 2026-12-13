// Spike B step 5: what this browser can decode. Fixed codec strings plus, when a clip is
// given, that clip's own tracks as Mediabunny sees them. No GPU numbers here.
import { ALL_FORMATS, BlobSource, Input } from 'mediabunny';
import type { SpikeContext } from './index';

const VIDEO = ['avc1.640028', 'hvc1.1.6.L93.B0', 'vp09.00.10.08', 'av01.0.04M.08', 'mp4v.20.9'];
const AUDIO = ['mp4a.40.2', 'opus', 'mp3', 'flac'];

async function supported(kind: 'video' | 'audio', codec: string) {
  try {
    const r =
      kind === 'video'
        ? await VideoDecoder.isConfigSupported({ codec, codedWidth: 1280, codedHeight: 720 })
        : await AudioDecoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2 });
    return r.supported ?? false;
  } catch (e) {
    return `error: ${e instanceof Error ? e.message : String(e)}`;
  }
}

export async function codecs({ file }: SpikeContext) {
  const webcodecs = typeof VideoDecoder !== 'undefined' && typeof AudioDecoder !== 'undefined';
  const fixed: Record<string, unknown> = {};
  if (webcodecs) {
    for (const c of VIDEO) fixed[c] = await supported('video', c);
    for (const c of AUDIO) fixed[c] = await supported('audio', c);
  }
  let clip = null;
  if (file) {
    const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
    try {
      clip = {
        format: (await input.getFormat()).name,
        tracks: await Promise.all(
          (await input.getTracks()).map(async (t) => ({
            type: t.type,
            codec: t.codec,
            codecString: await t.getCodecParameterString(),
            canDecode: await t.canDecode(),
          })),
        ),
      };
    } finally {
      input.dispose();
    }
  }
  return { userAgent: navigator.userAgent, webcodecs, fixed, clip };
}
