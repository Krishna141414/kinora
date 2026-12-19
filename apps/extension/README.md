# Extension

The Kinora Chrome extension (Manifest V3, built with WXT): a side panel next to any YouTube video that searches what was said and shows every moment. Part of V1 since the 2026-12-15 replan. Design: `docs/ARCHITECTURE.md` §11.

**Phase X (now):** only `lab*` entrypoints (spikes, never shipped). `npm run build:extension:lab` builds them into `.output/chrome-mv3-dev/`; `npm run lab:ext -- --spike <id>` loads that build into Krishna's installed Chrome (see `docs/plans/phase-x.md`). `npm run build:extension` is the release build: lab entrypoints are filtered out and `scripts/check-no-lab.mjs` fails the build if any reach it. The real extension is built in Phases 7–8.

`scripts/copy-runtime.mjs` copies ONNX Runtime's WASM files and Tesseract's worker, cores and English data into `public/vendor/` before each build, so no code or WASM is loaded from a CDN.

## Manual X1 run (Krishna, in his own Chrome)

YouTube gives the automated lab Chrome empty caption responses (bot check), so the player-caption method is measured by hand on 10 lectures. The lab build only acts on `youtube.com` (and loads model files from Hugging Face in later spikes); the X1 button uses no models and sends nothing anywhere. Runs stay inside the extension until you save them.

1. In PowerShell at `D:\projects\Kinora`: `npm run build:extension:lab`.
2. In Chrome open `chrome://extensions`, switch **Developer mode** on (top right).
3. Click **Load unpacked** and pick `D:\projects\Kinora\apps\extension\.output\chrome-mv3-dev`. "Kinora (lab)" appears. Pin it from the puzzle-piece menu.
4. Open the first lecture (list below). Let any ad finish. Click the Kinora icon: the lab side panel opens.
5. Click **Run X1 on this video** and wait for the status line (up to about a minute; captions may flash on and then go back to how they were). Don't touch the video meanwhile.
6. Open the next lecture in the same tab and repeat step 5. The panel lists the runs saved so far.
7. After the last one click **Save results file** and save it into `D:\projects\Kinora\evals\private\spikes\extension\` (keep the suggested name). If Chrome downloads it instead, move it from Downloads into that folder.
8. Tell Claude it's saved. Then remove the extension (step 3 page → **Remove**), which also deletes the runs stored inside it.

Lectures (10): `zWg7U0OEAoE` (manual), `prx1psByp7U` (English auto), `qHJjMvHLJdg` (Hindi auto), `XaXsJJh-Q5Y` (no captions), `yE6tIle64tU` (4 h, manual + auto), `1HuD2ryeOLg` (live recording), `NlgZy30Dv9A` (Gate Smashers, English manual on Hindi speech), `eAN5rFF53dA` (21 tracks), `81ymPYEtFOw` (Bengali + Hindi auto), `klwW5v4QTJo` (live, Hindi auto). Open each as `https://www.youtube.com/watch?v=<id>`.
