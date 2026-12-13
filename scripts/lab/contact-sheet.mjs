// Renders frame thumbnails as one captioned grid PNG, so many frames can be looked at at once.
//   node scripts/lab/contact-sheet.mjs <out.png> <cols> <file.jpg>...
// Headless installed Chrome with a throwaway context (never the lab profiles).
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

const [out, cols, ...files] = process.argv.slice(2);
const cells = files
  .map((f) => {
    const src = `data:image/jpeg;base64,${readFileSync(f).toString('base64')}`;
    const cap = `${basename(dirname(f))} ${Number(basename(f, '.jpg')) / 10}s`;
    return `<figure><img src="${src}"><figcaption>${cap}</figcaption></figure>`;
  })
  .join('');
const html = `<style>body{margin:4px;font:11px sans-serif;display:grid;grid-template-columns:repeat(${cols},160px);gap:4px}
figure{margin:0}img{width:160px;display:block}figcaption{white-space:nowrap;overflow:hidden}</style>${cells}`;
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
});
const page = await browser.newPage({ viewport: { width: Number(cols) * 164 + 8, height: 100 } });
await page.setContent(html);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log(out);
