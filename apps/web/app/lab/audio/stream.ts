// Spike B: stream a clip's audio as mono 16 kHz chunks with bounded memory (ARCHITECTURE §5.1).
import {
  ALL_FORMATS,
  AudioSampleSink,
  BlobSource,
  Input,
  type InputAudioTrack,
  type InputVideoTrack,
} from 'mediabunny';
import { labEvent } from '../bridge';
import { downmix, resample } from './resample';

/** First audio and video track the browser can decode (long-algo.mp4 has an extra mp4v track). */
export async function pickDecodableTracks(input: Input) {
  const first = async <T extends InputAudioTrack | InputVideoTrack>(tracks: T[]) => {
    for (const t of tracks) {
      if (await t.canDecode()) return t;
      labEvent('track-skipped', { type: t.type, id: t.id, codec: t.codec });
    }
    return null;
  };
  return {
    audio: await first(await input.getAudioTracks()),
    video: await first(await input.getVideoTracks()),
  };
}

/** Yields ~chunkSec of mono 16 kHz audio at a time; holds at most one chunk plus one sample. */
export async function* streamMono16k(file: File, chunkSec = 30, fromSec = 0, toSec = Infinity) {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  try {
    const { audio } = await pickDecodableTracks(input);
    if (!audio) throw new Error('No decodable audio track');
    const rate = audio.sampleRate;
    let parts: Float32Array[] = [];
    let have = 0;
    let startSec = fromSec;
    const flush = () => {
      const pcm = new Float32Array(have);
      let o = 0;
      for (const p of parts) pcm.set(p, (o += p.length) - p.length);
      parts = [];
      have = 0;
      return { startSec, samples: resample(pcm, rate, 16000) };
    };
    for await (const s of new AudioSampleSink(audio).samples(fromSec, toSec)) {
      const channels = Array.from({ length: s.numberOfChannels }, (_, i) => {
        const opts = { planeIndex: i, format: 'f32-planar' } as const;
        const ch = new Float32Array(s.allocationSize(opts) / 4);
        s.copyTo(ch, opts);
        return ch;
      });
      s.close();
      parts.push(downmix(channels));
      have += parts.at(-1)!.length;
      if (have >= chunkSec * rate) {
        const chunk = flush();
        startSec += chunk.samples.length / 16000;
        yield chunk;
      }
    }
    if (have) yield flush();
  } finally {
    input.dispose();
  }
}
