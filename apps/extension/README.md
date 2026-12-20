# Extension

The Kinora Chrome extension (Manifest V3, built with WXT): a side panel next to any YouTube video that searches what was said and shows every moment. Part of V1 since the 2026-12-15 replan. Design: `docs/ARCHITECTURE.md` §11.

**Phase X (now):** only `lab*` entrypoints (spikes, never shipped). `npm run build:extension:lab` builds them into `.output/chrome-mv3-dev/`; `npm run lab:ext -- --spike <id>` loads that build into Krishna's installed Chrome (see `docs/plans/phase-x.md`). `npm run build:extension` is the release build: lab entrypoints are filtered out and `scripts/check-no-lab.mjs` fails the build if any reach it. The real extension is built in Phases 7–8.

`scripts/copy-runtime.mjs` copies ONNX Runtime's WASM files and Tesseract's worker, cores and English data into `public/vendor/` before each build, so no code or WASM is loaded from a CDN.

## The one manual session (Krishna, in normal Chrome)

Everything only the real YouTube and a real click can show: captions on 10 lectures, page speed, jumping to a moment, Listen mode (permission, text quality, sound after stopping), reading the screen at 360p to 1080p, one protected film, the toolbar icon and the shortcut. The panel shows one step at a time and has the button for it. About 40 minutes including the install.

**Before you start:** sign-in doesn't matter. Turn the sound on and close other heavy programs.

**Install (2 minutes)**

1. Open `chrome://extensions` in Chrome.
2. Switch **Developer mode** on (top right).
3. Click **Load unpacked** and choose `D:\kinora-lab\session-extension`.
4. Click the puzzle-piece icon next to the address bar and pin **Kinora (lab)**.

**Run**

5. Open https://www.youtube.com/watch?v=zWg7U0OEAoE
6. Click the Kinora icon. The panel opens on the right.
7. Click **Choose the folder evals\private**, pick `D:\projects\Kinora\evals\private` and allow saving.
8. Follow the steps in the panel. If one doesn't work, click **Try again** once, then **Skip this step**.

Results save after every step to `evals\private\spikes\extension\manual-session-<time>.json`. You can close the panel and carry on later; it remembers the step.

**After**

9. Tell Claude "session done".
10. On `chrome://extensions` click **Remove** on Kinora (lab).

It runs only on youtube.com and contacts nothing else: the speech model is inside the folder. For Claude: `npm run build:extension:session` builds that folder (it refuses a half-downloaded model).
