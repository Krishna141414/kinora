// Spike F step 4: pdf-lib + @pdf-lib/fontkit (lab-only) + Noto Sans Devanagari (OFL) on the
// print test's text, to see whether pdf-lib shapes Devanagari (matras, reph, conjuncts).
//   node scripts/lab/pdf-devanagari.mjs
// @pdf-lib/fontkit 1.1.1's Indic shaper needs a global regeneratorRuntime it doesn't bundle
// (crashes without it). Lab only: borrow tesseract.js's copy to see past the crash.
import 'regenerator-runtime/runtime.js';
import fontkit from '@pdf-lib/fontkit';
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const LINES = [
  'कि की कु कू · र्श र्क र्म · ज़ फ़ ड़ · क्ष त्र ज्ञ श्र · द्ध द्व स्त्र',
  'रिकर्शन का बेस केस समझना ज़रूरी है, नहीं तो स्टैक ओवरफ़्लो हो जाता है।',
  'पैसे कैसे बचाएं — बहुत आसान तरीक़े, जो हर विद्यार्थी को पता होने चाहिए।',
];
const doc = await PDFDocument.create();
doc.registerFontkit(fontkit);
const font = await doc.embedFont(
  readFileSync('evals/private/spikes/fonts/NotoSansDevanagari-VF.ttf'),
  { subset: true },
);
const page = doc.addPage([595, 300]);
LINES.forEach((text, i) =>
  page.drawText(text, { x: 30, y: 250 - i * 40, size: i ? 14 : 20, font }),
);
const out = 'evals/private/spikes/pdf-lib-devanagari.pdf';
writeFileSync(out, await doc.save());
console.log(out);
