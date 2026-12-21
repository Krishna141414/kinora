// Copies the WASM runtimes into public/vendor so nothing executable is loaded from a CDN
// (Web Store: no remotely hosted code; SECURITY §10).
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const out = join(import.meta.dirname, '..', 'public', 'vendor');
// Package folder from its main entry (some packages don't export package.json).
const pkg = (name, from = require) => {
  const main = from.resolve(name);
  const marker = join('node_modules', name);
  return main.slice(0, main.lastIndexOf(marker) + marker.length);
};
const copy = (from, to) => {
  mkdirSync(dirname(join(out, to)), { recursive: true });
  copyFileSync(from, join(out, to));
};

// Transformers.js 4.3.2 uses ORT's asyncify build (WebGPU + WASM).
const ort = join(pkg('onnxruntime-web'), 'dist');
for (const ext of ['mjs', 'wasm']) copy(join(ort, `ort-wasm-simd-threaded.asyncify.${ext}`), `ort/ort-wasm-simd-threaded.asyncify.${ext}`);

// Tesseract.js 7: worker, LSTM cores, English best_int data (Phase 1 OCR registry).
copy(join(pkg('tesseract.js'), 'dist', 'worker.min.js'), 'tesseract/worker.min.js');
const core = pkg('tesseract.js-core', createRequire(join(pkg('tesseract.js'), 'package.json')));
for (const f of ['tesseract-core-lstm', 'tesseract-core-simd-lstm', 'tesseract-core-relaxedsimd-lstm'])
  for (const ext of ['js', 'wasm', 'wasm.js']) copy(join(core, `${f}.${ext}`), `tesseract/core/${f}.${ext}`);
copy(join(pkg('@tesseract.js-data/eng'), '4.0.0_best_int', 'eng.traineddata.gz'), 'tesseract/lang/eng.traineddata.gz');
console.log('vendor runtimes copied to', out);
