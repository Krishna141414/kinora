// Fails the release build if any lab entrypoint or file reached it (Phase X spikes never ship).
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const dir = join(import.meta.dirname, '..', '.output', 'chrome-mv3');
const files = readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile())
  .map((d) => relative(dir, join(d.parentPath, d.name)).replaceAll('\\', '/'));
const bad = files.filter((f) => /(^|\/)lab/i.test(f));
const manifest = readFileSync(join(dir, 'manifest.json'), 'utf8');
if (/lab/i.test(manifest.replace(/"name":\s*"Kinora"/, ''))) bad.push('manifest.json mentions lab');
if (bad.length) {
  console.error('Lab code in the release build:\n' + bad.join('\n'));
  process.exit(1);
}
console.log(`release build clean: ${files.length} files, no lab entries`);
