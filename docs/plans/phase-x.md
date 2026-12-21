# Phase X — Extension spikes: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** run spikes X1–X7 in a dev-only WXT extension on real YouTube in Krishna's installed Chrome, record real numbers, and decide the caption chain, model context, isolation, permission list and the YouTube verdict for features 5/6/8.

**Architecture:** `apps/extension` (WXT, MV3) holds only `lab*` entrypoints: a side panel page, an offscreen document for models, a YouTube content script and a MAIN-world hook. A Node driver (`scripts/lab/ext.mjs`) builds it, starts installed Chrome with a persistent lab profile, loads the build through the DevTools command `Extensions.loadUnpacked`, guards the GPU, monitors memory and runs one spike, writing JSON to `evals/private/spikes/extension/`. Phase 1's lab code (`apps/web/app/lab/**`) and `packages/core` are imported, not copied.

**Tech stack:** WXT 0.21.5 (Vite 8) · Transformers.js 4.3.2 (ORT-web bundled locally) · Tesseract.js 7.0.0 · Orama 3.1.18 · Dexie 4.4.7 · `packages/core` · Playwright 1.66.0 (driver only) · Vitest 5.1.2.

**Spec:** BUILD_PROMPT.md §Phase X (what), `docs/plans/phase-x-design.md` (how, incl. Krishna's decisions and the 27-lecture X1 set), ARCHITECTURE §11, SECURITY §10, `docs/research.md` E1–E10, `docs/spike-results.md` (Phase 1 numbers and model registry).

## Global Constraints
- Branch `feat/phase-x-extension-spikes`; Ponytail **Full**; Conventional Commits; never commit to `main`; update `docs/PROGRESS.md` and commit after every task.
- **Chrome:** `C:\Program Files (x86)\Google\Chrome\Application\chrome.exe`, headed, profile `D:\kinora-lab\profiles\kinora-ext-lab-chrome` (moved out of Temp 2026-12-20), flags `--enable-unsafe-extension-debugging` (+ `--auto-accept-this-tab-capture --allowlisted-extension-id=<lab id>` for automated Listen runs only), Playwright `ignoreDefaultArgs: ['--disable-extensions']`. Never bundled Chromium, never Krishna's real profile, logged out of YouTube.
- **GPU guard on every run:** the offscreen document's adapter (vendor, architecture, description, `shader-f16`) goes into the results; `isNvidiaAdapter` false → exit code 3, nothing recorded.
- **Safety stop:** `overLimit` from `scripts/lab/monitor.mjs` (GPU > 7,600 MiB, Chrome private > 10,240 MB).
- **Turbo session (Task 10): tell Krishna first, wait for his "go".**
- **Never download YouTube video or audio.** Never re-request caption URLs except the one 3-video E1 check (Task 4). Never automate more than one person watching would do.
- Caption text, transcripts and YouTube screenshots → `evals/private/spikes/extension/` only; committed docs hold numbers and decisions.
- YouTube sign-in wall, bot check or consent page → stop the run, tell Krishna.
- Installs: exact versions, CLAUDE.md §7 only (WXT now; `@wxt-dev/module-react` waits for Phase 7, design call 2).
- No remote code: ORT WASM and Tesseract worker/core/`eng` data served from the extension package.
- Context7 before each library's first use (WXT, Chrome sidePanel/offscreen/tabCapture/permissions/commands); HF MCP for any model question.
- Spike code is throwaway: unit tests only for helpers that move to `apps/extension/lib` or `packages/ml` later (named per task).

## Review Focus
1. **Captions from the previous video after SPA navigation:** a late `timedtext` response for video A arriving after the user moved to B must be dropped. → Task 3 `captionVideoId` test + `acceptCaption` test; Task 4 SPA run asserts zero mismatches.
2. **The hook breaking YouTube's own captions:** reading a `fetch` body consumes it unless cloned. → Task 3 uses `response.clone()`; Task 4 asserts the player still shows captions (`.ytp-caption-segment` present) after the hook read them.
3. **Captions left on (or a track changed) for the user after Kinora turned them on to read them:** → Task 4 asserts the captions toggle and track equal their values before the read.
4. **Listen mode text duplicated after a seek, or ad audio mixed into the lecture:** → Task 8 `mergeHeard` tests (overlap replaces) and the `isAd` stamp drops audio heard during an ad.
5. **The tab left silent:** capture mutes the tab unless played back, and a stopped capture must leave audio normal. → Task 8 level-meter assertion during Listen and after stop.

---

### Task 1: `apps/extension` scaffold (lab only, no remote code)

**Files:**
- Create: `apps/extension/package.json` (`@kinora/extension`, `"license": "PolyForm-Noncommercial-1.0.0"`, deps `wxt@0.21.5` dev, `@kinora/core: file:../../packages/core`, `@huggingface/transformers@4.3.2`, `tesseract.js@7.0.0`, `@orama/orama@3.1.18`, `dexie@4.4.7`, `@tesseract.js-data/eng@1.0.0`), `apps/extension/tsconfig.json` (extends `.wxt/tsconfig.json` + base strictness), `apps/extension/wxt.config.ts`
- Create: `apps/extension/scripts/copy-runtime.mjs` (copies ORT `.wasm`/`.mjs` from `onnxruntime-web/dist` and Tesseract `worker.min.js`, `tesseract.js-core` files and `eng.traineddata` into `public/vendor/`). `eng.traineddata` from `@tesseract.js-data/eng@1.0.0` (file `4.0.0_best_int/eng.traineddata.gz`, approved 2026-12-16), `apps/extension/scripts/check-no-lab.mjs`
- Create: `apps/extension/entrypoints/background.ts` (empty router for now)
- Modify: `.gitignore` (`.output/`, `.wxt/`, `*.zip`, `*.crx`, `apps/extension/public/vendor/`), root `package.json` (`dev:extension`, `build:extension:lab`, `build:extension`), `eslint.config.mjs` (extension block; boundary exception: `apps/extension/entrypoints/lab*` may import `apps/web/app/lab/**`), `vitest.config.ts` (project `extension`, `apps/extension/**/*.test.ts`), `apps/extension/README.md`

**Interfaces:**
- Produces: `npm run build:extension:lab` → `apps/extension/.output/chrome-mv3-dev/` (mode `development`, all `lab*` entrypoints); `npm run build:extension` → `.output/chrome-mv3/` with `filterEntrypoints` excluding names starting with `lab`, then `check-no-lab.mjs` exits 1 if any output file path or manifest entry contains `lab`.
- Produces: Vite alias `@lab-web` → `apps/web/app/lab` (dev mode only); `vendorUrl(path: string): string` in `apps/extension/entrypoints/lab-shared/vendor.ts` = `browser.runtime.getURL('/vendor/' + path)`.
- Manifest (lab): MV3, `minimum_chrome_version: "116"`, `permissions: ['sidePanel','storage','offscreen']`, `optional_permissions: ['tabCapture']`, `host_permissions: ['https://www.youtube.com/*']`, `action: {}`, `commands: { _execute_action: { suggested_key: { default: 'Alt+Shift+K' } } }`, CSP `extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'; connect-src 'self' https://huggingface.co https://*.hf.co"`.

- [ ] **Step 1:** Context7: WXT config (`manifest`, `filterEntrypoints`, `vite` alias, `webExt.disabled`), WXT `.wxt/tsconfig.json`, sidepanel + unlisted page + unlisted script entrypoints, `injectScript`; check WXT's Vite peer range against Vitest 5.1.2's Vite 8.4.2 (`npm ls vite` after install: one Vite, no duplicates).
- [ ] **Step 2:** Install exact versions; `npm run build:extension:lab` → manifest in `.output/chrome-mv3-dev/manifest.json` has the permissions above and no `http`-loaded scripts.
- [ ] **Step 3:** Add a dummy `lab-probe.content.ts`; `npm run build:extension` → `check-no-lab.mjs` passes (lab file absent); temporarily remove the filter → it exits 1. Restore.
- [ ] **Step 4:** `npm run lint && npm run typecheck && npm test` green; Vercel install unaffected (`apps/web` does not import `@kinora/extension`).
- [ ] **Step 5:** Commit `chore(extension): WXT lab scaffold, bundled ORT/Tesseract, no-lab release check`.

### Task 2: Lab driver + GPU guard in the extension

**Files:**
- Create: `scripts/lab/ext.mjs` (CLI), `scripts/lab/chrome.mjs` (launch + monitor helpers moved out of `run.mjs`), `scripts/lab/ext-args.test.mjs`
- Modify: `scripts/lab/run.mjs` (imports `chrome.mjs`; behaviour unchanged), root `package.json` (`"lab:ext": "node scripts/lab/ext.mjs"`)
- Create: `apps/extension/entrypoints/lab-offscreen/index.html` + `main.ts`, `apps/extension/entrypoints/lab.sidepanel/index.html` + `main.ts`, `apps/extension/entrypoints/lab-shared/{bridge.ts,messages.ts}`
- Modify: `apps/extension/entrypoints/background.ts` (create the one offscreen document on demand, reasons `WORKERS` + `USER_MEDIA`, justification string; route `lab:*` messages; `setPanelBehavior({ openPanelOnActionClick: true })`; panel enabled only on `youtube.com/watch` tabs via `tabs.onUpdated` + `sidePanel.setOptions`)

**Interfaces:**
- Consumes: `isNvidiaAdapter`, `parseNvidiaSmiLine`, `overLimit`, `findGaps` from `scripts/lab/monitor.mjs`; `getAdapterReport()` / `AdapterReport` from `apps/web/app/lab/gpu.ts` (via `@lab-web`).
- Produces (`chrome.mjs`): `launchLab({ profile, extensionDir?, listen? }) → { context, extensionId, page }`; `startMonitor(profile, limits) → { stop(): Summary }`.
- Produces (`ext.mjs`): `npm run lab:ext -- --spike <id> [--video <id>] [--params <json>] [--listen] [--isolated] [--fresh-profile]` → `evals/private/spikes/extension/<spike>-<video|none>-<iso>.json` with `{ spike, video, params, adapter, gpuBaselineMiB, gpuSamples, memSamples, gaps, events, result }`.
- Produces (extension): `window.__lab` on every lab page and the offscreen document (same `LabState` shape as Phase 1's `bridge.ts`); message `{ type: 'lab:adapter' }` → `AdapterReport` from the offscreen document.

- [ ] **Step 1:** Context7: Chrome `offscreen.createDocument` (reasons, one-document rule, `hasDocument`/`runtime.getContexts`), `sidePanel.setOptions`/`setPanelBehavior`, `commands`; Playwright `newBrowserCDPSession`, `context.serviceWorkers()`.
- [ ] **Step 2: Failing test** `ext-args.test.mjs`: `labArgs({ listen: false })` → contains `--enable-unsafe-extension-debugging`, not `--auto-accept-this-tab-capture`; `labArgs({ listen: true, extensionId: 'abc' })` → contains `--auto-accept-this-tab-capture` and `--allowlisted-extension-id=abc`. Run → FAIL.
- [ ] **Step 3:** Implement `labArgs({ listen, extensionId })` in `chrome.mjs`, then `launchLab`, `ext.mjs`, the offscreen/panel pages and background routing. Run → PASS; `npm run lab -- --spike gpu` (Phase 1 driver) still passes its guard.
- [ ] **Step 4: Live check:** `npm run lab:ext -- --spike gpu` → JSON with `adapter.vendor === 'nvidia'`; same extension id on a second launch (id stability for X6).
- [ ] **Step 5:** Commit `feat(extension-lab): driver, offscreen document, GPU guard`.

### Task 3: X1 code — caption hook, transcript panel, track choice

**Files:**
- Create: `apps/extension/entrypoints/lab-hook.ts` (unlisted script, MAIN world), `apps/extension/entrypoints/lab-youtube.content.ts` (`matches: ['https://www.youtube.com/*']`, `runAt: 'document_start'`; acts only on `/watch`)
- Create: `apps/extension/lib/captions/{tracks.ts,tracks.test.ts}` (moves to production in Phase 7)
- Modify: `wxt.config.ts` (`web_accessible_resources` for `lab-hook.js` on youtube.com)

**Interfaces:**
- Produces (`tracks.ts`):
  - `type CaptionTrack = { languageCode: string; kind: 'asr' | 'manual'; name: string; vssId: string }`
  - `isTimedTextUrl(url: string): boolean` (path ends `/api/timedtext`)
  - `captionVideoId(url: string): string | null` (the `v` param)
  - `acceptCaption(url: string, currentVideoId: string): boolean`
  - `pickTrack(tracks: CaptionTrack[], spokenLang?: string): CaptionTrack | null` — manual over auto; the spoken language (default: the language of the auto track, which YouTube makes from the audio) over other languages; never a translated track.
  - `devanagariShare(text: string): number` (Devanagari letters / all letters, 0–1).
- Produces (content script → page): `window.postMessage({ kinoraLab: token, type: 'timedtext', url, body, at })`; content script result on `window.__lab` (via the driver) `{ videoId, method: 'player' | 'panel', ok, msToText, track, cues, segments, windows, devanagariShare, chapters, error? }`.

- [ ] **Step 1: Failing tests** `tracks.test.ts`:
  - `isTimedTextUrl('https://www.youtube.com/api/timedtext?v=abc&lang=en&fmt=json3')` → true; `'https://www.youtube.com/watch?v=abc'` → false.
  - `captionVideoId('https://www.youtube.com/api/timedtext?v=yE6tIle64tU&lang=hi')` → `'yE6tIle64tU'`; no `v` → null.
  - `acceptCaption(urlFor('A'), 'B')` → false; `(urlFor('A'), 'A')` → true.
  - `pickTrack([hiAuto, enManual, hiManual])` → `hiManual`; `pickTrack([bnAuto, hiAuto], 'hi')` → `hiAuto`; `pickTrack([enManual])` → `enManual` (only option); `pickTrack([])` → null.
  - `devanagariShare('यह SQL है')` → between 0.5 and 0.7; `devanagariShare('hello')` → 0.
- [ ] **Step 2:** `npm test -- --project extension` → FAIL (module missing).
- [ ] **Step 3:** Implement `tracks.ts` → PASS.
- [ ] **Step 4:** Implement the hook (wraps `fetch` and `XMLHttpRequest`; reads `response.clone().text()`; never calls `fetch` itself) and the content script (injects the hook with `injectScript(..., { keepInDom: true })`; method `player`: read the track list and turn captions on through `#movie_player` if no `timedtext` arrived within 3 s, then restore the previous captions state; method `panel`: open "Show transcript", read rows, scroll until the row count stops growing, close; parse with `parseJson3` / `parsePanelRows` from `@kinora/core`, then `buildWindows`).
- [ ] **Step 5: Smoke run** on lecture #14 (`zWg7U0OEAoE`): both methods `ok`, cue count > 300, CC still visible on the player after the read.
- [ ] **Step 6:** Commit `feat(extension-lab): X1 caption hook, transcript panel reader, track choice`.

### Task 4: X1 runs — 27 lectures, SPA navigation, E1 check

**Files:**
- Create: `scripts/lab/x1-lectures.json` (the 27 ids + expected spoken language + "Covers" note from the design table; metadata only), `scripts/lab/x1-summary.mjs` (private JSON → numbers table)
- Modify: `docs/spike-results.md` (new section "Extension spikes" → X1 table), `docs/PROGRESS.md`

**Interfaces:**
- Consumes: Task 3 result shape; `npm run lab:ext -- --spike x1 --video <id>`; `--spike x1-spa --params scripts/lab/x1-spa.json` (6 ids, opened by clicking links); `--spike x1-e1` (3 ids: #14, #16, #1).
- Produces: per-video private JSON; table columns: `#, video, method, ok, ms to text, cues, cues/min, track (kind:lang), picked right?, Devanagari %, chapters, error`. Summary rows: success rate per method; "either method" success rate; E1 result (empty body yes/no ×3); SPA mismatches (must be 0).

- [ ] **Step 1:** Run all 27 (one `ext.mjs` call per video, sequential, light). Assert per run: captions toggle and track restored (Review Focus 3); CC visible after the read (Review Focus 2).
- [ ] **Step 2:** SPA run over #9 → #10 → #11 → #12 → #6 → #7: each video's captions arrive, `acceptCaption` drops any late response, no previous-video text in the result.
- [ ] **Step 3:** E1 check on #14, #16, #1 (lab-only code path behind `--spike x1-e1`). Auto-translate check on #16 and #24: switch the player to an auto-translated track (`tlang`), confirm the hook tags it as translated and `pickTrack` never chooses it.
- [ ] **Step 4:** `x1-summary.mjs` → table into `spike-results.md`; the 5 track-choice cases (#4, #5, #6, #7, #13) listed for Krishna's 30-second spot check.
- [ ] **Step 5:** Commit `docs(spikes): X1 caption reading on 27 lectures`.

### Task 5: X3 dots + player control, and the end-to-end search (Done-when 2)

**Files:**
- Create: `apps/extension/lib/overlay/{dots.ts,dots.test.ts}`; modify `lab-youtube.content.ts` (Shadow DOM dots via `createShadowRootUi`, player commands), `lab.sidepanel/main.ts` (search box, results list, click → seek)
- Create: `apps/extension/entrypoints/lab-shared/search.ts` (keyword + phonetic index from captions via `createLectureIndex`, `findMoments`)

**Interfaces:**
- Produces (`dots.ts`): `dotLefts(starts: number[], durationSec: number): number[]` (fractions 0–1, clamped, `NaN`/≤ 0 duration → `[]`), `sameVideo(a: string | null, b: string | null): boolean`.
- Produces (messages): panel → background → content script `{ type: 'lab:seek', sec }`, `{ type: 'lab:play' }`, `{ type: 'lab:pause' }`, `{ type: 'lab:dots', starts: number[] }`; content script → panel `{ type: 'lab:captions', videoId, cues }`.
- Consumes: `parseJson3`, `buildWindows`, `createLectureIndex`, `prepareQuery`, `findMoments` from `@kinora/core`.

- [ ] **Step 1: Failing tests** `dots.test.ts`: `dotLefts([0, 30, 60], 60)` → `[0, 0.5, 1]`; `dotLefts([90], 60)` → `[1]`; `dotLefts([10], 0)` → `[]`; `dotLefts([10], NaN)` → `[]`; `sameVideo('a','a')` → true, `('a', null)` → false. Run → FAIL; implement → PASS.
- [ ] **Step 2:** Context7: WXT `createShadowRootUi` (anchor, `onRemove`, SPA `wxt:locationchange`).
- [ ] **Step 3:** Build dots + player commands + panel search; run `--spike x3` on #14, #1, #19: theater (`t`), fullscreen (`f`), hover-expanded bar, window resize, one ad if served, SPA to another video (old dots gone). Record seek error (|asked − `currentTime`|), long tasks > 50 ms from our script, screenshots → private.
- [ ] **Step 4: Done-when 2:** in the lab panel, a query on #14 (English) and a Hinglish query on #1 list moments from captions; clicking one seeks the video (assert `currentTime` within 1 s of the moment's jump point).
- [ ] **Step 5:** X3 table into `spike-results.md`; commit `feat(extension-lab): X3 dots, player control, caption search end to end`.

### Task 6: X2 offscreen models, panel close, isolation

**Files:**
- Modify: `lab-offscreen/main.ts` (load Swift / e5 through the Phase 1 workers via `@lab-web`, `env.backends.onnx.wasm.wasmPaths = vendorUrl('ort/')`), `lab.sidepanel/main.ts` (clip picker → extension IndexedDB `lab-clips`; same model run in the panel page for comparison)
- Modify: `wxt.config.ts` (env `LAB_ISOLATED=1` adds `cross_origin_embedder_policy: { value: 'require-corp' }` + `cross_origin_opener_policy: { value: 'same-origin' }`)

**Interfaces:**
- Consumes: `AsrRequest` + worker from `apps/web/app/lab/spikes/asr.worker.ts`; embed spike from `apps/web/app/lab/spikes/embed.ts`; registry revisions from `docs/spike-results.md`.
- Produces: `--spike x2-models` (context: `offscreen` | `panel`; device `webgpu` | `wasm`), `--spike x2-close` (10-min job, panel closed at 60 s, reopened at 120 s), `--isolated`; results `{ context, crossOriginIsolated, loadMs, rtf, numThreads, hfOk, youtubeOk }`.

- [ ] **Step 1:** Context7: Transformers.js `env.backends.onnx.wasm` paths and threads in an extension; Chrome manifest COEP/COOP keys.
- [ ] **Step 2:** Runs: Swift WebGPU fp32 + WASM q8, e5 WebGPU fp16 + WASM q8, on `GROUP BY.mp4` (2:53), in offscreen and panel. Compare RTF with Phase 1 (Swift GPU 0.06–0.10, WASM 0.16–0.49).
- [ ] **Step 3:** Panel-close run: progress keeps increasing while the panel is closed.
- [ ] **Step 4:** Isolated build: `crossOriginIsolated` true in offscreen? WASM multi-threaded RTF; Hugging Face downloads still load; YouTube content script still works.
- [ ] **Step 5:** X2 table; commit `feat(extension-lab): X2 models in the offscreen document, isolation check`.

### Task 7: X6 storage + cache

**Files:**
- Create: `apps/extension/entrypoints/lab-shared/store.ts` (Dexie lab DB `kinora-lab`: table `lectures` keyed by `youtubeId`, holding cues + Orama `json` snapshot)

**Interfaces:**
- Consumes: Task 5 index (`serialiseIndex` / `restoreIndex` from `@kinora/core`), Task 6 model loads.
- Produces: cache check through `x2-models` runs (each is a fresh Chrome; counts bytes fetched from `huggingface.co`/`*.hf.co`; `--offline` cuts those hosts off), so no separate `x6-cache` spike; `--spike x6-reopen` (save #1 → reload tab → ms to first result), quota from `navigator.storage.estimate()`, `persist()` result.

- [ ] **Step 1:** Context7: Dexie in extension pages; Transformers.js cache (Cache API) in `chrome-extension://`.
- [ ] **Step 2:** Runs: second launch re-downloads 0 model bytes; reopen-to-first-result time; quota numbers; whether `unlimitedStorage` is needed for models (~0.5–1.2 GB) + library.
- [ ] **Step 3:** X6 table; commit `feat(extension-lab): X6 cache and storage in the extension origin`.

### Task 8: X4 Listen mode code + 1-minute smoke run

**Files:**
- Create: `apps/extension/lib/listen/{heard.ts,heard.test.ts}` (moves to `packages/ml` in Phase 3)
- Modify: `background.ts` (`permissions.request` handled first in the panel click, `tabCapture.getMediaStreamId({ targetTabId })` → offscreen), `lab-offscreen/main.ts` (`getUserMedia` tab audio+video, `AudioContext` playback, level meter, 16 kHz resample via `@lab-web/audio/resample`, Silero VAD → ASR), `lab-youtube.content.ts` (stamps every 250 ms: `{ t: performance.now(), videoTime, rate, paused, isAd }`, `isAd` = `#movie_player` has class `ad-showing`)

**Interfaces:**
- Produces (`heard.ts`):
  - `type Stamp = { t: number; videoTime: number; rate: number; paused: boolean; isAd: boolean }`
  - `type Heard = { start: number; end: number; text: string }` (video seconds)
  - `toVideoTime(wallMs: number, stamps: Stamp[]): number | null` (interpolates from the last stamp before `wallMs` using `rate`; `null` if paused or `isAd`)
  - `mergeHeard(heard: Heard[], next: Heard): Heard[]` (sorted; any existing item overlapping `next` is removed, `next` inserted)
- Produces: `--spike x4 --video <id> --params { rate, model: 'swift'|'apex', device: 'webgpu'|'wasm', minutes }` → `{ rtf, lagSec, keptPace, audibleShare, wer?, heard: Heard[] }`.

- [ ] **Step 1: Failing tests** `heard.test.ts`:
  - `toVideoTime(1000, [{ t: 0, videoTime: 10, rate: 2, paused: false, isAd: false }])` → `12`.
  - paused stamp → `null`; `isAd` stamp → `null`; no stamp before `wallMs` → `null`.
  - `mergeHeard([{start:0,end:10,text:'a'}], {start:5,end:15,text:'b'})` → `[{start:5,end:15,text:'b'}]`; non-overlapping → both, sorted by `start`.
- [ ] **Step 2:** Run → FAIL; implement → PASS.
- [ ] **Step 3:** Context7: `tabCapture.getMediaStreamId`, `permissions.request` from extension pages, offscreen `USER_MEDIA`, `AudioContext` playback of a captured stream.
- [ ] **Step 4:** Light smoke run (no Turbo): #14, 1 minute, 1×, Swift WebGPU, with the test flags: text arrives, `audibleShare` > 0.95, after stop the video's audio still plays (Review Focus 5). Also record: does `getMediaStreamId` succeed when started from a panel button without a toolbar-icon press first?
- [ ] **Step 5:** Commit `feat(extension-lab): X4 Listen mode pipeline`.

### Task 9: X5 frames code + smoke run

**Files:**
- Modify: `lab-youtube.content.ts` (canvas `drawImage` from the page `<video>` every 2 s, dHash via `@lab-web/vision/dhash`, changed frames → JPEG data URL → offscreen), `lab-offscreen/main.ts` (frames from the tab-capture video track with `MediaStreamTrackProcessor`; OCR via Tesseract from `vendorUrl('tesseract/')`; SigLIP via Phase 1 `clip.ts`)

**Interfaces:**
- Consumes: `dhash`/`hamming` from `apps/web/app/lab/vision/dhash.ts`, `apps/web/app/lab/spikes/ocr.ts`, `apps/web/app/lab/spikes/clip.ts` (Phase 1 thresholds: hamming 8, MAD 12, 20 s gap).
- Produces: `--spike x5 --video <id> --params { source: 'canvas'|'capture', quality: 'medium'|'large'|'hd720'|'hd1080', minutes }` → `{ framesSeen, black, tainted, kept, ocrReadablePct, msPerFrame, droppedFramesDelta, pictureP5?, chromeCpuPct, gpuUtilPct, gpuTempC, otherTabJankMs }` (Krishna's usability condition; the driver samples Chrome CPU from Windows counters and GPU utilisation/temperature from `nvidia-smi`; a second tab measures its own frame timing).

- [ ] **Step 1:** Smoke run (no Turbo): #19, 1 minute, canvas, `hd720`: frames non-black, not tainted, OCR returns text.
- [ ] **Step 2:** Commit `feat(extension-lab): X5 frame capture from the page video and the tab stream`.

### Task 10: The Turbo session — X4 + X5 runs (Krishna's "go" first)

- [ ] **Step 1: Message Krishna:** "Turbo session next (~2 h): plug in the charger, switch to Turbo, leave the laptop alone. Reply 'go'." **Wait.**
> **Changed 2026-12-20 (option A, DECISIONS):** Steps 2–4 run on Krishna's own clips on the local page (`--local`), not on YouTube:
> - **X4** `long-algo.mp4`: Swift WebGPU 1× 10 min, 1.5× 5 min, 2× 10 min; Apex WebGPU 1× and 2× 10 min; Swift WASM 1× 10 min, 2× 5 min, isolated 2× 5 min; handling run 7 min. `MIT9_04F13_lec01_300k.mp4`: Swift and Apex 1× 5 min. WER against each clip's `.srt`.
> - **X5** `CODECLIP`, `GROUP BY`, `long-algo` from the canvas; `long-algo` from the capture; a lighter setting (every 4 s, SigLIP off).
> - Qualities 360p to 1080p, the protected film and the no-caption lecture need real YouTube → the manual session (Task 11).

- [ ] **Step 2: X4 runs** (each with the GPU guard + monitor): #14 10 min Swift WebGPU at 1×, 1.5×, 2×; Apex WebGPU at 1×, 2×; Swift WASM at 1×, 2× (and multi-threaded if Task 6 isolation worked); #1 10 min at 1× Swift + Apex; handling run on #14 (seek back 60 s, pause 30 s, speed change, panel close/reopen; an ad if served). WER vs the manual track from X1's private JSON (Phase 1 `metrics/srt.ts` WER).
- [ ] **Step 3: Done-when 3:** #21 (no captions) 10 min Listen at 1× → searchable in the lab panel; audio audible throughout.
- [ ] **Step 4: X5 runs:** #1, #19, #18 × qualities 360/480/720/1080 × source canvas (and capture at 720); 5 min each; one DRM film (fails cleanly?). Usability: if any run shows lag, Chrome CPU sustained > 50 %, or a fan/heat spike (Krishna tells me if he hears the fan), re-run with lighter settings (frame check every 4 s / 8 s, OCR only on changed frames, SigLIP WASM or off) and record the lightest acceptable setting.
- [ ] **Step 5:** X4 + X5 tables, proposed verdicts for features 5/6/8 by the design's rule; PROGRESS; commit `docs(spikes): X4 Listen mode and X5 frames on YouTube`.

### Task 11: Krishna's one manual session (~40 minutes, real YouTube, normal Chrome)

> **Changed 2026-12-20 (option A):** one guided session replaces this step, the manual X1 run and the real-YouTube parts of X3–X5. Steps: `apps/extension/README.md`.

- [ ] **Step 1 (replaced, kept for the record):** Give Krishna: the `.output/chrome-mv3-dev` path and the steps — Load unpacked in a **new** Chrome profile → open lecture #14 → toolbar icon opens the panel; `Alt+Shift+K` opens it; the panel is disabled on a non-watch page; "Listen" shows the real permission prompt → allow → the audio keeps playing → stop.
- [ ] **Step 2:** Record the results in the X2/X4 tables; commit.

### Task 12: X7 review, results, decisions, PR

**Files:**
- Create: `CHROMEWEBSTORE.md` (draft: single purpose, permission justifications, privacy/data-use answers only; template from the `chrome-extensions` skill `references/webstore/chromewebstore-template.md`)
- Modify: `docs/spike-results.md` (X7 table + "Extension spikes" summary), `docs/DECISIONS.md`, `docs/research.md` (only if a finding changed), `docs/SECURITY.md` §10 if the permission list changed, `CHANGELOG.md`, `docs/PROGRESS.md`, `BUILD_PROMPT.md` (Setup line: module-react in Phase 7, if Krishna agrees)

- [ ] **Step 1:** Permission list from what X1–X6 actually used, a justification each; `tabCapture` optional confirmed; release-build scan for script/WASM URLs outside the package (`check-no-lab.mjs` extended: no `https://` in `script`/`importScripts`/`wasm` paths); CSP; single purpose; privacy answers; YouTube Terms re-read against what the spikes do.
- [ ] **Step 2:** DECISIONS rows: caption chain (with X1 rates), model context, isolation yes/no, permission list, `activeTab` yes/no (from Task 8), feature 5/6/8 verdicts (pending Krishna), React module timing.
- [ ] **Step 3:** `npm run lint && npm run typecheck && npm test && npm run build && npm run build:extension` green; secrets check clean; `git status` shows no files from `evals/private/`.
- [ ] **Step 4:** GStack `/review` on the branch diff; fix findings.
- [ ] **Step 5:** PR `feat(extension-lab): spikes for captions, side panel, dots, listen mode, frames, storage, store policy`; CI + Vercel preview green (`/` 200, `/lab` 404); show Krishna the Done-when list with evidence; **he approves the YouTube feature verdicts**; merge only on his OK.
