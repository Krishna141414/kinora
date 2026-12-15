// Spike F step 3: the installed Chrome, headless, prints /lab/print-test to PDF.
//   node scripts/lab/print-test.mjs   (needs `npm run dev -w @kinora/web` running)
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const out = 'evals/private/spikes/print-test.pdf';
mkdirSync('evals/private/spikes', { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
});
const page = await browser.newPage();
await page.goto('http://localhost:3000/lab/print-test');
await page.pdf({ path: out, format: 'A4', printBackground: true });
await browser.close();
console.log(out);
