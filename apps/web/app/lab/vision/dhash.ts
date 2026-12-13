// Spike C: frame change detection on 64×36 grayscale frames (ARCHITECTURE §5.4).

/** 64-bit difference hash: 9×8 area-mean grid, bit = left cell brighter than its right neighbour. */
export function dHash64(gray: Uint8Array, w = 64, h = 36): bigint {
  const cell = (cx: number, cy: number) => {
    const [x0, x1] = [Math.floor((cx * w) / 9), Math.floor(((cx + 1) * w) / 9)];
    const [y0, y1] = [Math.floor((cy * h) / 8), Math.floor(((cy + 1) * h) / 8)];
    let s = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s += gray[y * w + x]!;
    return s / ((x1 - x0) * (y1 - y0));
  };
  let hash = 0n;
  for (let y = 0; y < 8; y++) {
    const row = Array.from({ length: 9 }, (_, x) => cell(x, y));
    for (let x = 0; x < 8; x++) hash = (hash << 1n) | (row[x]! > row[x + 1]! ? 1n : 0n);
  }
  return hash;
}

export function hamming(a: bigint, b: bigint): number {
  let v = a ^ b;
  let n = 0;
  for (; v; v &= v - 1n) n++;
  return n;
}

export function meanAbsDiff(a: Uint8Array, b: Uint8Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i]! - b[i]!);
  return s / a.length;
}

/** RGBA of a 64×36 image (e.g. canvas ImageData) → Rec. 601 luma, one byte per pixel. */
export function toGray64x36(img: { data: Uint8ClampedArray; width: number; height: number }) {
  const g = new Uint8Array(img.width * img.height);
  for (let i = 0; i < g.length; i++) {
    const [r, gr, b] = [img.data[i * 4]!, img.data[i * 4 + 1]!, img.data[i * 4 + 2]!];
    g[i] = Math.round(0.299 * r + 0.587 * gr + 0.114 * b);
  }
  return g;
}
