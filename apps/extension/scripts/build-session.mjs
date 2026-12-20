// Builds Krishna's guided session (lab build + the Swift model files, so nothing is downloaded) and
// copies it out of the repo, where later lab builds can't change the copy loaded into Chrome.
import { execSync } from 'node:child_process';
import { cpSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MODEL = 'Hirecentive-D3l/Whisper-Hindi2Hinglish-Swift-ONNX';
const from = join('D:\\kinora-lab\\models', MODEL);
const to = 'D:\\kinora-lab\\session-extension';
// files.txt: "path size" for the pinned revision. A half-finished download must not be packed.
const sizes = Object.fromEntries(readFileSync(join(from, 'files.txt'), 'utf8').trim().split(/\r?\n/).map((l) => l.split(' ')));
for (const f of ['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/encoder_model.onnx', 'onnx/decoder_model_merged.onnx']) {
  const size = statSync(join(from, f), { throwIfNoEntry: false })?.size;
  if (size !== Number(sizes[f])) throw new Error(`${f}: ${size ?? 'missing'} bytes, expected ${sizes[f]}`);
}
execSync('npx wxt build --mode development', { stdio: 'inherit', env: { ...process.env, WXT_LAB_SESSION: '1' } });
rmSync(to, { recursive: true, force: true });
cpSync('.output/session-mv3', to, { recursive: true });
cpSync(from, join(to, 'models', MODEL), { recursive: true });
console.log(`Load unpacked from ${to}`);
