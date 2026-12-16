import { err, ok, type Result } from '../types/result';

const sizeError = (what: string, got: number, want: number) =>
  err('E_PACK_INVALID', `${what} is ${got} bytes; the manifest says ${want}.`);

function checkDims(vectors: readonly Float32Array[], dims: number) {
  for (const [i, v] of vectors.entries())
    if (v.length !== dims)
      throw new RangeError(`Vector ${i} has ${v.length} dims, expected ${dims}.`);
}

/** `embeddings.bin`: vectors back to back, Float32 little-endian, windows order. */
export function encodeEmbeddings(vectors: readonly Float32Array[], dims: number): Uint8Array {
  checkDims(vectors, dims);
  const view = new DataView(new ArrayBuffer(vectors.length * dims * 4));
  vectors.forEach((v, i) => v.forEach((x, j) => view.setFloat32((i * dims + j) * 4, x, true)));
  return new Uint8Array(view.buffer);
}

/** Inverse of {@link encodeEmbeddings}; the length must match `count × dims` and every value be finite. */
export function decodeEmbeddings(
  bytes: Uint8Array,
  count: number,
  dims: number,
): Result<Float32Array[]> {
  if (bytes.byteLength !== count * dims * 4)
    return sizeError('embeddings.bin', bytes.byteLength, count * dims * 4);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Float32Array[] = [];
  for (let i = 0; i < count; i++) {
    const v = new Float32Array(dims);
    for (let j = 0; j < dims; j++) v[j] = view.getFloat32((i * dims + j) * 4, true);
    if (!v.every(Number.isFinite))
      return err('E_PACK_INVALID', `Vector ${i} has a non-finite value.`);
    out.push(v);
  }
  return ok(out);
}

/** `clip.bin`: per vector a Float32 LE scale (max |x| / 127), then `dims` Int8 values. */
export function encodeClip(vectors: readonly Float32Array[], dims: number): Uint8Array {
  checkDims(vectors, dims);
  const stride = 4 + dims;
  const view = new DataView(new ArrayBuffer(vectors.length * stride));
  vectors.forEach((v, i) => {
    const scale = v.reduce((m, x) => Math.max(m, Math.abs(x)), 0) / 127;
    view.setFloat32(i * stride, scale, true);
    v.forEach((x, j) => view.setInt8(i * stride + 4 + j, scale ? Math.round(x / scale) : 0));
  });
  return new Uint8Array(view.buffer);
}

/** Inverse of {@link encodeClip} (lossy: error ≤ half a step = max / 254). */
export function decodeClip(bytes: Uint8Array, count: number, dims: number): Result<Float32Array[]> {
  const stride = 4 + dims;
  if (bytes.byteLength !== count * stride)
    return sizeError('clip.bin', bytes.byteLength, count * stride);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out: Float32Array[] = [];
  for (let i = 0; i < count; i++) {
    const scale = view.getFloat32(i * stride, true);
    if (!Number.isFinite(scale) || scale < 0)
      return err('E_PACK_INVALID', `CLIP vector ${i} has a broken scale.`);
    const v = new Float32Array(dims);
    for (let j = 0; j < dims; j++) v[j] = view.getInt8(i * stride + 4 + j) * scale;
    out.push(v);
  }
  return ok(out);
}
