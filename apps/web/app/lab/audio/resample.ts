// Spike B: downmix + resample to 16 kHz for Whisper (ARCHITECTURE §5.1).

/** Averages channels into one mono track. */
export function downmix(channels: Float32Array[]): Float32Array {
  const out = new Float32Array(channels[0]?.length ?? 0);
  for (const ch of channels)
    for (let i = 0; i < out.length; i++) out[i]! += ch[i]! / channels.length;
  return out;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/**
 * Band-limited resampling with a Hann-windowed sinc, so content above the new Nyquist is
 * filtered out instead of aliasing down into the speech band. Kernels are precomputed per
 * phase (polyphase): 48 → 16 kHz has 1 phase, 44.1 → 16 kHz has 160.
 * shortcut: each call treats its input as a whole signal (edges see zeros); when streaming
 * ~30 s chunks the seam error is a few samples. Carry `half` samples of history if it shows in WER.
 */
export function resample(x: Float32Array, from: number, to: number, taps = 16): Float32Array {
  if (from === to) return x.slice();
  const ratio = from / to;
  const fc = Math.min(1, 1 / ratio) * 0.9; // cutoff as a fraction of the input Nyquist
  const half = Math.ceil(taps * Math.max(1, ratio));
  const g = gcd(from, to);
  const phases = to / g;
  const kernels = new Map<number, Float32Array>();
  const kernel = (p: number) => {
    let k = kernels.get(p);
    if (k) return k;
    // Taps for input offsets 1-half … half from floor(t), where t - floor(t) = p / phases.
    k = new Float32Array(2 * half);
    let sum = 0;
    for (let j = 0; j < k.length; j++) {
      const d = p / phases - (j + 1 - half);
      const sinc = d === 0 ? 1 : Math.sin(Math.PI * fc * d) / (Math.PI * fc * d);
      sum += k[j] = sinc * (0.5 + 0.5 * Math.cos((Math.PI * d) / half));
    }
    for (let j = 0; j < k.length; j++) k[j]! /= sum;
    kernels.set(p, k);
    return k;
  };
  const y = new Float32Array(Math.round(x.length / ratio));
  for (let i = 0; i < y.length; i++) {
    const num = i * from; // t = num / to, exact in integers
    const c = Math.floor(num / to);
    const k = kernel((num % to) / g);
    const base = c + 1 - half;
    let acc = 0;
    if (base >= 0 && base + k.length <= x.length) {
      for (let j = 0; j < k.length; j++) acc += x[base + j]! * k[j]!;
    } else {
      let w = 0; // at the edges, renormalise over the taps that exist
      for (let j = 0; j < k.length; j++) {
        const n = base + j;
        if (n >= 0 && n < x.length) {
          acc += x[n]! * k[j]!;
          w += k[j]!;
        }
      }
      acc = w ? acc / w : 0;
    }
    y[i] = acc;
  }
  return y;
}
