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
// No remote code (Web Store rule, SECURITY §10): every http(s) URL in shipped code must be on this list.
const KNOWN_URLS = [
  // Tesseract's own defaults for its core and language data; we pass local corePath/langPath and the CSP blocks jsDelivr.
  'https://cdn.jsdelivr.net/npm/tesseract.js-core@v',
  'https://cdn.jsdelivr.net/npm/@tesseract.js-data/',
];
// Lab code bundled into a non-lab entrypoint (the file names alone don't show it).
const LAB_MARKERS = /["'`]lab:|lab\.html|lab-offscreen|lab-hook/;
for (const f of files.filter((f) => /\.(m?js|html)$/.test(f))) {
  const text = readFileSync(join(dir, f), 'utf8');
  if (LAB_MARKERS.test(text)) bad.push(`${f}: contains lab code (${text.match(LAB_MARKERS)[0]})`);
  const urls = text.match(/https?:\/\/[^"'`\s)]+/g) ?? [];
  for (const u of urls) if (!KNOWN_URLS.includes(u) && !/^https?:\/\/www\.w3\.org\//.test(u)) bad.push(`${f}: remote URL ${u}`);
}
if (bad.length) {
  console.error('Release build check failed:\n' + bad.join('\n'));
  process.exit(1);
}
console.log(`release build clean: ${files.length} files, no lab entries, no unknown remote URLs`);
