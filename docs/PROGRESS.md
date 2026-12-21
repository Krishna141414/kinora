# PROGRESS — Kinora

## Now
**Phase X (extension spikes) done 2026-12-21.** PR #8 squash-merged as `cd6645e` (CI `lint · typecheck · test · build` + Vercel green; preview `/` 200, `/lab` 404). `main` CI green on `cd6645e`; production deploy `dpl_FuK7YjP4cnBMX4rvNWaPEiFY4hV2` READY; `usekinora.vercel.app` + `kinora-lake.vercel.app`: `/` 200 (title "Kinora"), `/lab` 404. Branch `feat/phase-x-extension-spikes` deleted locally and on GitHub.

**Next: Phase 3 (`packages/ml`, workers and the pipeline), on a fresh branch off `main`.** Start by merging this progress PR (`docs/phase-x-done`), then read CLAUDE.md, `docs/`, BUILD_PROMPT §Phase 3. Carry into Phase 3 from Phase X:
- The cached-model offline fix (Transformers.js size-checks without the pinned revision; lab `apps/extension/lab/ort-env.ts` answers them from our cache) must move into `packages/ml`; the website needs it too.
- `dpack` → `dpack/browser.js` alias (Orama persistence pulls Node `stream` otherwise): the website needs it in Phase 4.
- Our own Swift ONNX export is Phase 3's first step (the lab used the community port).
- Later phases: offscreen document owns Listen, panel re-attaches, guided toolbar-icon click (Phase 8); picture search measured at 720p (Phase 8); screen reading only at ≥ 1080p, no Slides PDF / screenshots on YouTube (Phase 8); `world: "MAIN"` content script for the caption hook (Phase 7); Tesseract's jsDelivr strings in the worker (Phase 17 risk).

**Paused 2026-12-21 after the merge** (Krishna). gstack upgraded 1.112.0.0 → 1.113.1.0 after the merge (no migrations; telemetry off; no hooks enabled). No dev server or lab Chrome running. Lab profiles and model files stay in `D:\kinora-lab\` (keep; deleting means downloading ~1.5 GB again).

### Phase X — log (done 2026-12-21)

**Lab profiles moved 2026-12-20** from `%LOCALAPPDATA%\Temp` to **`D:\kinora-lab\profiles\`** (outside the repo; `profilePath` in `scripts/lab/chrome.mjs`), so Windows Storage Sense can be on. Moved: `kinora-ext-lab-chrome` (Phase X) and the Phase 1 ones `kinora-lab-chrome`, `kinora-lab-b`, `kinora-lab-b-firefox`, `kinora-lab-b-msedge`, `kinora-lab-f` (7.1 GB, all 2,262 files SHA-256 compared before the originals were removed). Cache checked from the new place: Swift loads in 4.7 s with 6 bytes fetched. Keep this folder; deleting it means downloading again.

**Resumed 2026-12-21.** Steps 1–4 and 7 done. **Paused 2026-12-21 by Krishna: Turbo (step 6) NOT started.** Krishna chose **"go + quality runs"**: when they say go, the Turbo session also includes the extra screen-reading runs below (step 5b). Nothing is running; everything is committed.
- Apex encoder (370 MB) and SigLIP now cached in `kinora-ext-lab-chrome` (all four models complete). Lab build is the `LAB_LISTEN=1` one.
- Step 3: local page stayed local (no `STOP`, no `googlevideo.com`), SigLIP 369 ms/frame. Step 4 trials (1 min, `long-algo`): Swift WebGPU 2× RTF 0.08, WER 0.23, 150/3570 frames dropped; Apex WebGPU 1× RTF 0.20, WER 0.12.
- **Manual session (step 7) done 2026-12-21**, 19 of 20 steps in `evals/private/spikes/extension/manual-session-2026-12-21T09-29-42-698Z.json`; the film step was skipped (YouTube Movies storefront unreachable in India: DRM untested). Captions: player method ok on 9/10 with a signed-out, real Chrome (the no-caption video fails cleanly, `E_YT_NO_CAPTIONS`); panel ok on 9/10. Jump 3/3. Listen English "OK: some words wrong", Hinglish "Good"; sound stayed on, English RTF 0.08.
- **Bug found and fixed (`1d57bb6`):** "Cannot capture a tab with an active stream" on the Hinglish Listen step until the extension was reloaded. Cause: a Listen run whose panel page went away mid-run is never stopped, and Chrome refuses new captures of a tab we still capture (`orphan-check` spike: reproduced, then fixed). A tab switch does *not* unload the side panel. Fix: before a new capture the background checks `tabCapture.getCapturedTabs()` and stops our own active capture. **Phase 8:** the offscreen document owns Listen; the panel re-attaches to a running Listen (Stop button) instead of starting a second one.
- **Phase 8 UX (Krishna):** capture needs the toolbar icon (or shortcut) on the page first; the first Listen failed with "not invoked". The real panel must guide this clearly (point at the icon, retry by itself after the click).
- Screen reading at 360p/480p/720p/1080p: 3/0/0/48 % readable, but only 2 frames per quality, all from the same 30 s (30:00). OCR found 16–23 lines per frame at 360p, 480p and 1080p, so text was on screen; the 720p run kept 1 frame with no lines (inconclusive). Phase 1 screen clips read 45–64 % at native size, so low quality is the likely cause; not proven.
- Lab only: the folder permission was asked again on some steps (the session saves after a step without a click, and Chrome had dropped the folder grant); the real extension writes no files.

Also on disk: `D:\kinora-lab\models\` (Swift files, sizes checked) and `D:\kinora-lab\session-extension` (Krishna's session build, final, with the real permission prompt; don't rebuild unless the code changes).

**Resume steps used during Phase X (all done; kept for the record, don't re-run)** (PowerShell, from `D:\projects\Kinora`, branch `feat/phase-x-extension-spikes`). Steps 2, 3, 4 and 6 use the same Chrome profile: one at a time.
1. Lab build: `$env:LAB_LISTEN='1'; npm run build:extension:lab; Remove-Item Env:LAB_LISTEN`. Don't rebuild while a run is going.
2. Apex: `node scripts/lab/ext.mjs --spike x2-models --params scripts/lab/x2/x2-apex-download.json --no-build --limit-min 240`. Finished only if the last line starts with `done` and the exit code is 0. (The first try ended in an error after 39 min: its worker looked for ONNX Runtime on a CDN. Cause not found; the next run, with a fresh build, got past the decoder and was downloading the encoder. If the error comes back, look at `wasmPaths` in `lab/ort-env.ts`.)
3. SigLIP + the first real test of the local-page fix on this profile: `node scripts/lab/ext.mjs --spike x5 --local long-algo.mp4 --listen --no-build --limit-min 60 --params '{\"source\":\"canvas\",\"quality\":\"auto\",\"minutes\":0.5,\"startSec\":60}'`. It must not say `STOP: the real YouTube loaded`, and the result's `hosts` must hold no `googlevideo.com`.
4. Short `x4` trials on the local page, 1 min each, Swift at 2× and Apex at 1× (both failed on 2026-12-20 because the real YouTube loaded): same command with `--spike x4` and `model`/`device`/`dtype` as in `scripts/lab/matrices/X4-X5.json`. Then `npx tsx scripts/lab/x45-summary.ts` must show a WER.
5. **Remind Krishna about the Turbo session (charger, Turbo mode, leave the laptop alone, ~2 h 5 min) and wait for "go".**
5b. **Quality runs (approved by Krishna 2026-12-21, not built yet):** before Turbo, add an X5 canvas option that scales each frame to 360p / 480p / 720p / 1080p height before OCR, and add rows to `scripts/lab/matrices/X4-X5.json` for `CODECLIP.mp4` and `GROUP BY.mp4` at each of the four heights (~10 min extra, same frames, only the size changes). It answers whether low quality or the content caused the manual session's 3 / 0 / 0 / 48 % readable. Build it, smoke one row (1 min), then remind Krishna again and wait for "go". **Built 2026-12-21:** X5 param `scaleHeight` (canvas source only; resizes each changed frame before OCR, no YouTube bitrate blur), 8 rows (SigLIP off, 1 min each, same `startSec` as the existing rows), matrix now 25 rows. Smoke `CODECLIP` 360p: frames 576×360, 30 ticks / 4 sent / 1 kept, OCR readable 10 % (213 ms/frame), hosts only the extension + local page. Only 1 kept frame per minute on CODECLIP, so each row is a thin sample. **Krishna said go 2026-12-21** with the CODECLIP quality rows at 3 min (`5b367a7`). **Turbo started 2026-12-21** (25 rows, ~2 h 25 min), log `evals/private/spikes/turbo-2026-12-21.log`. After it: redo step 1 (the last row leaves the isolated build).
- **Turbo done 2026-12-21** (11:25–13:39 UTC, exit 0): rows 1–24 `done`, row 25 (Swift WASM 2×, **isolated build**) failed with `Error starting tab capture`; a 1-min repro failed the same way (2 of 2). The normal build's Listen rows all worked, so **cross-origin isolation breaks tab capture in the offscreen document** (cause inside Chrome not checked). Task 12's isolation decision must weigh this against 4 WASM threads. Step 1 redone (normal `LAB_LISTEN=1` build, no `cross_origin` keys).
- X4 (local clips, all 100 % audible, 0–4 dropped pieces): Swift WebGPU RTF 0.05–0.08 (WER 0.13 at 1×, 0.16 at 1.5×, 0.30 at 2×); Apex WebGPU RTF 0.14 at 1× (WER 0.13), 0.20 at 2× (0.28); Swift WASM RTF 0.14 at 1× (0.15), 0.17 at 2× (0.34); MIT 9.04 1×: Swift 0.05 / WER 0.12, Apex 0.13 / 0.12. Chrome CPU 1 %, GPU temp max 64 °C. Every setting kept pace at 2×; accuracy falls at 2×.
- X5 quality runs (`scaleHeight`, 1 OCR'd frame per row, so thin): CODECLIP 360/480/720/1080 → readable 10 / 23 / 0 / 46 % (native 1198p: 46 %); GROUP BY → 0 / 0 / 0 / 67 % (native: 33 %). Tesseract found 10–13 lines at every CODECLIP size; only confidence dropped. Same pattern as the manual session's 3 / 0 / 0 / 48 %, without any YouTube blur, so **size alone is enough to make the text unreadable below 1080p**; the content is readable. CODECLIP at 3 min still kept 1 frame (7 reached the offscreen document).
6. Turbo: `node scripts/lab/matrix.mjs scripts/lab/matrices/X4-X5.json` (17 runs; the last one rebuilds the extension as the isolated build, so redo step 1 afterwards).
7. Krishna's manual session (~40 min, steps in `apps/extension/README.md`). They say "session done"; results are in `evals/private/spikes/extension/manual-session-*.json`. It needs nothing from steps 1–6, but not at the same time as Turbo.
8. X4/X5 tables and verdicts for features 5/6/8, then Task 12 (X7, decisions, `/review`, PR; merge only on Krishna's OK).
   **2026-12-21 (Krishna: go with step 8 and Task 12, verdicts before the PR):** ✅ manual session, X4, X5, quality runs, 1080p availability (21 / 27 lectures; probe with streams blocked), X2 isolation update, X7 and a summary in `spike-results.md`; ✅ DECISIONS: caption chain, offscreen models, no isolation (Krishna), Listen speed (Krishna), no `activeTab`, remote-URL check; **pending Krishna:** permissions (+ `unlimitedStorage`), features 5/8 at ≥ 1080p, feature 6 not on YouTube; ✅ SECURITY §10, BUILD_PROMPT setup line (React module in Phase 7), CHANGELOG, `CHROMEWEBSTORE.md` draft; ✅ `check-no-lab.mjs` fails on unknown remote URLs (tested both ways); ✅ Done-when 3 shown on a local clip (2-min Listen → "peak finding" found at 1:29.7, a never-said control gets coverage 0). ✅ checks green (lint, typecheck, 397 tests, website build, extension release build, secrets 274 files). ✅ GStack `/review` (inline): **1 critical, fixed:** the release build bundled the lab message router into `background.js` and `check-no-lab.mjs` still said clean (it checked only file names and the manifest). Now the background returns early outside development (release `background.js` 2.66 kB → 504 B) and the check also scans shipped files for lab markers (old build fails, new build passes, lab build still routes: GPU spike ok). Two doc numbers corrected (GPU 9–17 %, dropped frames ≤ 0.6 %). **Krishna approved verdicts 3–5 (2026-12-21):** picture search + Copy code at ≥ 1080p (picture search re-measured at 720p in Phase 8), no Slides PDF and no screenshots on YouTube, `unlimitedStorage` (now in the release manifest). PRD, ARCHITECTURE §11.5/11.6, SECURITY §10, DECISIONS, BUILD_PROMPT Slides tab, `CHROMEWEBSTORE.md` updated. Next: push, PR, Krishna's OK, merge; then gstack 1.113.1.0 and pause.

### Phase X steps
| Step | What | Status |
|---|---|---|
| 0 | PR #7 (Phase 2 progress + BUILD_PROMPT Phase 2 marked done): CI + Vercel green, preview `/` 200, `/lab` 404; squash-merged as `bb0384e`; local `main` updated | ✅ 2026-12-16 |
| 0b | Browser check: Krishna's **installed Chrome 158 loads an unpacked extension** through the CDP command `Extensions.loadUnpacked` (flag `--enable-unsafe-extension-debugging`, plus `ignoreDefaultArgs: ['--disable-extensions']` in Playwright); `--load-extension` is ignored by branded Chrome. The extension page's WebGPU adapter: `nvidia` / `blackwell`. **Playwright's bundled Chromium is not needed** (so no extra Windows Graphics setting) | ✅ 2026-12-16 (throwaway probe, profile deleted) |
| 1 | Krishna approved the run setup (installed Chrome via CDP, logged out, tab-capture test flags for automated Listen runs + one real prompt by hand) and gave the X1 channel list. X1 set picked: 27 lectures checked through page metadata only (streams blocked, no caption text): 3 with no captions, 5 over 2 h, 2 live recordings, 9 with chapters, 12 Hindi auto tracks | ✅ 2026-12-16 |
| 2 | Design `docs/plans/phase-x-design.md` + plan `docs/plans/phase-x.md` (12 tasks); **approved by Krishna** with all 6 calls, `@tesseract.js-data/eng` approved (npm version is 1.0.0, MIT, holding the Apache-2.0 `4.0.0_best_int` file; "4.0.0" was the folder name), and a new condition for features 5/6/8: the laptop stays usable while watching | ✅ 2026-12-16 |
| T1 | `apps/extension` scaffold: WXT 0.21.5 (shares Vite 8.4.2 with Vitest), lab manifest, `copy-runtime.mjs` (ORT asyncify pair + Tesseract worker/LSTM cores/eng data into `public/vendor/`), release build drops `lab*` entrypoints and `check-no-lab.mjs` fails it if one slips in (checked both ways with a probe), ESLint ignores + boundary rule (only lab code may import `@lab-web`, checked with probe files), Vitest project `extension`, root scripts `dev:extension`, `build:extension:lab`, `build:extension`, `lab:ext`. Findings: Transformers.js' WASM cache loads ORT's loader from a `blob:` URL, which extension CSP blocks → lab sets `env.useWasmCache = false` (to confirm in X2); Tesseract likely needs `workerBlobURL: false` for the same reason (to confirm in X5) | ✅ lint, typecheck, 368 tests |
| T2 | Lab driver `scripts/lab/ext.mjs` (`npm run lab:ext`): builds, launches installed Chrome with `labArgs`, `Extensions.loadUnpacked`, GPU guard on the **offscreen document's** adapter, monitor + safety stop, JSON to `evals/private/spikes/extension/`. Shared helpers moved to `scripts/lab/chrome.mjs` (Phase 1 `run.mjs` re-checked: still guards and runs). `nvidia-smi` now also logs GPU temperature (for the usability condition). Extension: service worker (offscreen lifecycle, panel only on watch tabs, icon opens panel), offscreen document, lab panel (`lab.html`, also the driver's control page). Live: offscreen + panel adapter `nvidia / blackwell`, `shader-f16`; extension id stable across launches (`becjmgkg…`) | ✅ 2026-12-16, 372 tests |
| T3 | X1 code: MAIN-world hook `entrypoints/lab-hook.ts` (observes the player's own `timedtext` XHR/fetch, never requests captions; player commands `info/setTrack/translate/restore/navigate`, lab-only `e1`), content script `lab-youtube.content.ts` (injects the hook at `document_start`, drops responses for another video), `lib/captions/tracks.ts` (track choice, URL checks, Devanagari share; 8 tests), `lab/youtube.ts` (player and transcript-panel readers), spikes `x1`, `x1-spa`, `x1-e1`. Hook ships only in the lab build (`web_accessible_resources` dev-only; release build re-checked clean). `packages/core` `sha256Hex`: one-line cast for the extension's stricter DOM types. **Smoke on #14 and #16:** transcript panel ✅ (341 / 426 cues); player method ❌: the player's own `timedtext` XHR (`fmt=json3`, `pot` present) returns **200 with an empty body**, twice, and CC shows nothing. Not a hook bug and not a token race (second ask also empty): a bot wall on the automated, logged-out Chrome. Per the design, stopped; Krishna chose option A on 2026-12-19 (DECISIONS) | ✅ |
| T3b | Manual X1 for Krishna: lab panel "Run X1 on this video" (both methods on the tab in front; runs kept in the extension's IndexedDB `kinora-lab-x1-manual`), "Save results file" (file picker, else a normal download to move into `evals/private/spikes/extension/`), "Clear". Steps + 10-lecture list in `apps/extension/README.md`. Lab build scanned: the only hosts in its code are youtube.com plus library strings (Tesseract's jsDelivr defaults, overridden and blocked by the extension CSP; a Dexie error link; a JSON-schema id). Button checked in the lab on #14 | ✅ 2026-12-19 |
| T4 | X1 automated half, 27 lectures (`docs/spike-results.md` → Extension spikes): transcript panel **24 / 27** (the 3 failures are the 3 no-caption lectures), 2.3–7.5 s to text; player method 0 / 27 (bot wall, empty 200s; E1 also 200 / 0 bytes); track choice right on all (fixed mid-run: spoken language from the default **audio** track, `spokenLang` + 3 tests); SPA 6 / 6 after two reader fixes (rows scoped to the expanded panel; wait for row text + `ytd-watch-flexy[video-id]`, retry a stale read); auto-translate not measurable (manual half). Found: `dpack` (Orama persistence) pulled Node `stream` into extension pages → WXT alias to `dpack/browser.js` (**the website needs the same in Phase 4**) | ✅ 2026-12-19 |
| T5 | X3 on #14, #1, #19: moments from panel captions, click → seek: position accepted 9 / 9 (**corrected 2026-12-20:** playing on after the seek is not shown, see T8), dots **0 px** error in normal / theater / fullscreen / hover / resize / restored, removed on SPA navigation; our main-thread cost 1–2 ms. Seeks during an ad are ignored by YouTube → wait out ads first (`cs:ad-wait`) | ✅ 2026-12-19 |
| T6 | X2 on `GROUP BY.mp4` (table in `docs/spike-results.md`), 2026-12-20: offscreen is **not** slower than the panel (WebGPU 0.060 vs 0.061 the same evening; the 2026-12-19 slow runs were the downloading runs); single-thread WASM 0.14–0.17 in both, with rare 3–4× slower runs in both (cause not proven); panel closed 60 s → 47 of 100 segments done meanwhile; isolated build: 4 threads, WASM 0.086–0.090, Hugging Face downloads and the YouTube script still work. Panel-close job changed from 10 to 50 min of audio (10 min finished before the panel closed) | ✅ 2026-12-20 |
| T7 | X6 (table in `docs/spike-results.md`): relaunch downloads 0 model bytes; **found and fixed:** cached models failed to load with Hugging Face unreachable (Transformers.js size-checks without our pinned revision, so it misses its own cache); now 0 requests and faster loads (Swift WebGPU ~4 s → 1.3–1.5 s). **Phase 3 must carry this into `packages/ml`.** Reopen to first result 319 ms (4 h lecture) / 179–219 ms (2.4 h). `persist()` refused → propose `unlimitedStorage` (Task 12) | ✅ 2026-12-20 |
| T8 | X4 smoke: capture, playback and transcription work for ~45 s (RTF 0.02, text ~4 s after it is heard). Not shown: text quality, sound after stopping. Capture is refused unless the extension was invoked on the page (toolbar icon or shortcut). **YouTube stops playback after ~45 s** (stop condition). Lab fixes: Chrome kept running a service worker cached on 2026-12-16 (the driver now clears that registration at launch); playback start checks the player's state, not `play()`'s promise; aborted runs save a screenshot and the player's state | ✅ smoke; long runs → T10 |
| T8b | **Option A** (Krishna, 2026-12-20). (1) Local watch page `scripts/lab/fake-youtube.mjs`: the driver answers `www.youtube.com` from disk with Krishna's own clip, so the extension runs unchanged. **Corrected the same evening:** in the main lab profile YouTube's own service worker, left from earlier runs, bypassed the driver, so 2 trial runs (about 3 min each; the video never started) and the start of a third, stopped early, loaded the real YouTube. Now the driver removes that service worker and stops unless the page title is the local page's. (2) Guided session `apps/extension/lab/session.ts`: one panel, one step at a time, saved to `evals/private/` after every step; dry-run on the local page passes for every step, Listen included (capture pre-granted there: automation can't click Chrome's permission prompt, so the prompt itself is first seen in Krishna's session). (3) **Found:** opening the panel from `action.onClicked` with `sidePanel.open({ tabId })` opens it and allows tab capture; both carry over to the next lecture in the tab, and the panel closes off watch pages. With Chrome's built-in `openPanelOnActionClick` the DevTools click allowed capture but opened no panel (a limit of the DevTools click or of Chrome, not checked). Phase 7 uses `onClicked` | 🔨 |

### After the Phase 2 merge (2026-12-16)
- ✅ PR #6 squash-merged as `a0846a7` (CI `lint · typecheck · test · build` + Vercel green on `30dae08`); branch `feat/phase-2-core` deleted locally and on GitHub; `main` CI green on `a0846a7`.
- ✅ Production deploy `dpl_ESvdL8HVB3T3m3TXLYnSmx61z11T` READY; `usekinora.vercel.app` + `kinora-lake.vercel.app`: `/` 200 (title "Kinora"), `/lab` and `/lab/print-test` 404.
- ✅ GStack upgraded 1.111.7.0 → 1.112.0.0 (between phases, Krishna's call); no migrations, telemetry still off, no hooks enabled (setup's optional pre-push secrets hook left off).

### Phase 2 (`packages/core` + caption parsers): 2026-12-16, done
Ran on `feat/phase-2-core` (fresh off `main`), Ponytail Full.

| Task (`docs/plans/phase-2.md`) | Status |
|---|---|
| Plan: design replan addendum + task plan | ✅ |
| 0 Setup (deps, coverage) | ✅ |
| 1 Types ✅ · 2 Parsers ✅ · 3 Phonetic ✅ · 4 Segments ✅ · 5 Vocab ✅ · 6 Search ✅ · 7 Topics ✅ · 8 Moments ✅ · 9 Export ✅ · 10 Pack ✅ · 11 Sanitise ✅ · 12 Persist + demo + re-measure ✅ | ✅ |
| Checks on the branch: lint, typecheck, 364 tests (257 core), core line coverage 99.1 % (≥ 90), `npm run core:demo` prints moments for EN / Hinglish / Devanagari queries | ✅ |
| Whole-branch review (GStack `/review`, inline, 2026-12-16; the earlier review agent had stopped at the usage limit with no results) | ✅ 4 findings + 1 gate question. **Critical, fixed:** a copied transcript line that starts with a spoken time ("10:30 tak break hai") became a new cue (start 630 s, end 304 s); now, when times sit on their own lines, a time at the start of a text line stays text. **Fixed:** `indexWindows` listed windows Orama had refused (duplicate id, wrong vector size); Topic Index 14.8 s → ~1 s and subject-word correction ~8 s → ~1 s on a 2 h 40 min lecture (work hoisted out of loops; output hashes identical before/after). Regression tests for both bugs fail on the old code. Gate question: the 5 MB parse timing bound (1 s → 3 s in `c091f32`): Krishna kept 3 s as justified (DECISIONS) |
| Fix pass | ✅ lint, typecheck, 366 tests (259 core), core lines 99.1 %, `core:demo` unchanged |
| Krishna's two answers: timing bound kept; plural rule on (test + DECISIONS) | ✅ 367 tests (260 core), core lines 99.1 % |
| `buildWindows` guard (Krishna, before merge): RangeError for `overlap` outside [0, 1) and `sizeSec` ≤ 0 (both made the loop endless) | ✅ 368 tests, test hung on the old code |
| PR #6 (https://github.com/Krishna141414/kinora/pull/6) → CI → Krishna's OK → merge | ✅ CI green on `045c7bc` and again on `30dae08`; preview `/` 200, `/lab` 404; Krishna approved; squash-merged as `a0846a7` |

**Subject-word re-measure (decided 2026-12-16: plural rule ON, re-run gives 8 changes, 0 wrong):** the ported rule (strict + heard word ≥ 4 letters) makes 9 changes over 15 transcripts: 8 right ("group buy" → GROUP BY) and 1 wrong; 0 wrong on SQL clips and long-algo (was 1, "few" → fovea); 1 wrong on MIT 9.04 10–20 min (Apex flattens "ganglion cells" → "ganglion cell"). Plural variant → 0 wrong, no cost: **on** (Krishna, 2026-12-16). Two-word variant: 6–34 extra matches per transcript, nearly all wrong: stays off. Table: `docs/spike-results.md` Spike E "Phase 2 re-measure".

Housekeeping done 2026-12-16: PR #5 merged (`951a4ae`); the old `feat/phase-2-core` deleted locally and on GitHub (its 3 docs commits were checked line by line against `main`: all present except one superseded PROGRESS status line); `chrome-extensions` skill installed and mapped to Phases X, 7, 8, 17 (DECISIONS 2026-12-16). Local `docs/replan-extension-first` is squash-merged (PR #4) but kept until Krishna says.

### Replan (done)
On branch `docs/replan-extension-first` (deleted after the merge), Ponytail Lighter (docs).

### Replan steps (REPLAN §9)
| Step | What | Status |
|---|---|---|
| 1 | Save Phase 2 work (committed, not merged) | ✅ `feat/phase-2-core` pushed (3 docs-only commits). Those commits were also fast-forwarded into the replan branch (DECISIONS: they touch the same files) |
| 2 | Branch `docs/replan-extension-first` | ✅ |
| 3 | Archive `BUILD_PROMPT.md` → `docs/history/BUILD_PROMPT_pre-replan.md`; replan doc → `docs/history/` | ✅ |
| 4 | Research → `docs/research.md` "Extension replan research" (E1–E10) | ✅ Context7 (WXT, Chrome APIs) + web search; Last30days not run (the questions were API facts, not trends) |
| 5 | Update every doc (PRD, ARCHITECTURE, DESIGN_SYSTEM, DATABASE, SECURITY, TESTING, CODE_STYLE, CLAUDE.md, BUILD_PROMPT, v1-plan, DECISIONS, PROGRESS, CHANGELOG, README) | ✅ + `apps/extension/README.md`, placeholder script phases |
| 6 | Self-check (no "V1 = website only" / "extension = V2"; 13 features, Phase 1 picks, Quality plan, effects intact) | ✅ greps clean; fixed 6 stale phase numbers + "YouTube mode" → "YouTube paste mode"; secrets check, lint, typecheck, 106 tests pass |
| 7 | Commit, PR, stop and show Krishna | ✅ PR #4 (https://github.com/Krishna141414/kinora/pull/4), CI + Vercel preview green; waiting for Krishna |
| 7b | Krishna's review (2026-12-16): approved phase map, `packages/db`, `@wxt-dev/module-react`, Fontsource fonts, no Storybook, Web Store fee in Phase 17; asked for the licence switch before merging | ✅ licence → PolyForm Noncommercial 1.0.0 (LICENSE, 4 `package.json` + lockfile, README, CLAUDE.md §1/§7/§9, DECISIONS, CHANGELOG); dependency licences checked (DECISIONS 2026-12-16); Chrome extension skill proposed, **not installed** |
| 8 | Squash-merge PR #4, production check | ✅ 2026-12-16: CI (`lint · typecheck · test · build`) and Vercel preview green on `02d788f` (preview `/` 200, `/lab` 404); squash-merged as `8fca857`; `main` CI green; production deploy `dpl_4hRTCfAuXzkVDvDhtnCiVfyFo2Nh` READY; `usekinora.vercel.app` + `kinora-lake.vercel.app`: `/` 200 (title "Kinora"), `/lab` and `/lab/print-test` 404. GitHub shows the licence as "Other" (its detector doesn't know PolyForm; expected) |

### Replan audit: what's already done vs the replan
Everything not listed stays valid as built (Phase 0 CI, secrets check, Vercel, branch protection; Phase 1 picks and the Quality plan; Phase 2 decisions).

| # | Area | What must change or be added | Why | Fixed in |
|---|---|---|---|---|
| 1 | Phase 0 CI | CI builds and tests `apps/extension` (build:extension, extension e2e on a fake YouTube page) | Two surfaces ship; an extension break must fail CI | 7 (build), 14 (full e2e) |
| 2 | Phase 0 scripts | Root `dev`/`build` only run the website; add `dev:extension`, `build:extension` | WXT needs its own dev/build | X (dev), 7 (build) |
| 3 | Phase 0 branch protection | Add the extension build/e2e jobs as required checks | Merge only with green CI on both surfaces | 7 |
| 4 | Phase 0 `.gitignore` | `.output/`, `.wxt/`, `*.zip`, `*.crx` (`*.pem` is already blocked by the secrets check) | WXT build output and signing keys must never be committed | X |
| 5 | Phase 0 ESLint | Boundary rules for `packages/ui`, `packages/db`, `apps/extension`; the colour-literal rule widened to those folders; Next.js rules kept off non-Next packages; "Dexie only in `apps/web/lib/db`" moves to `packages/db` | New packages; tokens-only rule must hold everywhere | 4 (db), 5 (ui), 7 (extension) |
| 6 | Phase 0 workspaces | `file:` deps for `@kinora/ui` and `@kinora/db` (the `@kinora` npm scope is someone else's); Vercel install still gets every package `apps/web` imports | Same reason as the PR #1 fix | 4, 5 |
| 7 | Phase 0 TypeScript/Vitest | WXT's generated types in tsconfig; Vitest projects for `packages/ui`, `packages/db`, `apps/extension`; check WXT's Vite version against Vitest 5.1.2 | New packages need typecheck and tests | X, 4, 5, 7 |
| 8 | Phase 0 placeholders | `apps/extension/README.md` said "V2"; `test:smoke`/`eval:report`/`build:sample` pointed at old phases | Renumbering | ✅ this PR |
| 9 | Phase 0 issue form | `bug_report.yml` gets a surface (extension/website) + extension version field | Reports from two surfaces | 13 |
| 10 | Phase 1 model picks | Still valid. Re-measure speed in the extension's offscreen document (WebGPU there, WASM threads) | Different context than a website tab | X (X2) |
| 11 | Phase 1 Swift export | The community Swift ONNX port may be used only in the Phase X spikes; our own export stays Phase 3's first step | Licence/trust of shipped weights | 3 |
| 12 | Phase 1 COOP/COEP | Website plan unchanged (`/app/**`, Phase 13). The extension needs its own answer (manifest COOP/COEP keys) | Multi-threaded WASM is 5.1× faster; the extension is a different origin | X (X2/X6) → 13 |
| 13 | Phase 1 CSP hosts | Extension `connect-src` = the same Hugging Face hosts + `'wasm-unsafe-eval'` | Extension CSP is separate from the website's | 7, 13 |
| 14 | Phase 1 downloads | The download manager must work in the extension origin too; each origin downloads once | Per-origin cache (research E9) | 3, 7 |
| 15 | Quality plan §1 | Listen mode must keep pace on CPU (RTF < 0.5 at 2×) | Real-time, not a file you can wait on | X (X4) |
| 16 | Quality plan / Spike C | Frame thresholds and OCR re-checked on YouTube quality (adaptive bitrate, 360–1080p) | Spike C used local files | X (X5) |
| 17 | Phase 2 parsers | YouTube caption parsers: json3 (manual + auto, rolling events) and transcript-panel rows | Captions are the main transcript source on YouTube | 2 |
| 18 | Phase 2 schemas | Lecture: `transcriptSource`, `captionTrack`, `listenedRanges`, optional `models.asr/vad/ocr`, YouTube refinement (video id required, no file); new error codes `E_YT_NO_CAPTIONS`, `E_YT_CAPTIONS_READ`, `E_LISTEN_PERMISSION` | Caption lectures have no ASR model and no file | 2 |
| 19 | Phase 2 Pack | YouTube Packs = index + video id, no `thumbs/` or `slides/` (allowlist per `sourceType`) | Never store YouTube media | 2 |
| 20 | Phase 2 segmenting/moments | Auto-caption cues have no punctuation → split on pauses/time; a captions-only fixture (no screen data, no penalty) | Different input shape | 2 |
| 21 | Phase 2 phonetic key | ≥ 5 pairs of English technical words written in Devanagari | Hindi auto-captions write English terms in Devanagari | 2 (+ X1 check, 3 eval questions) |
| 22 | Phase 2 Report sanitiser | `surface` + extension version fields; YouTube ids stripped | Report a problem from both surfaces, nothing private | 2 |
| 23 | Phase 2 IDs | Lecture id stays a ULID; lookup/upsert by `youtubeId` | One schema for both kinds of lecture | 4 (repos) |
| 24 | Settings | Extension settings keys (shortcut, dots on/off, Listen consent) | Extension-only settings | 7 |
| 25 | PlayerAdapter / Play all | Move to `packages/ui`, add the `youtube-page` adapter | Shared panel, three players | 6 (type + controller), 7 (adapter) |

### Phase 2 steps (paused for the replan)
| Step | What | Status |
|---|---|---|
| 0 | PR #3 production check | ✅ 2026-12-15: Vercel production deploy of `f0f8148` READY (`dpl_8Tew1roRECWJGjvBGzquxFXhahDn`); `usekinora.vercel.app/` 200, `/lab` and `/lab/print-test` 404 |
| 1 | Plan: Krishna's answers recorded (depth switch, local subject-word re-test, MeSH medical list, Pack dtype + prefix tests → Phase 3; DECISIONS 2026-12-15); design `docs/plans/phase-2-design.md` written | ⏳ design waits for Krishna's approval, then `docs/plans/phase-2.md` |

### Before Phase 2 (2026-12-15)
Phase 1 done. Docs PR #3 added the Quality plan and logged Krishna's PR #2 review decisions.

### After the Phase 1 merge (2026-12-15)
- ✅ PR #2 (https://github.com/Krishna141414/kinora/pull/2), reviewed and approved by Krishna, squash-merged into `main` as `da79287`. Branch `feat/phase-1-spikes` deleted (local and remote).
- ✅ Production deploy checked: Vercel build of `da79287` READY in ~28 s, aliased to `usekinora.vercel.app` and `kinora-lake.vercel.app`. `/` returns 200 with title "Kinora"; `/lab` and `/lab/print-test` return 404, so no lab code ships.
- ✅ GStack upgraded 1.110.3.0 → 1.111.7.0 (no migrations needed). Anonymous usage data stays off (`telemetry: off`).
- ✅ Krishna's review decisions logged (DECISIONS 2026-12-15): COOP/COEP on `/app/**` in Phase 14; the heard subject word must be ≥ 4 letters (Phase 2 port); Phase 3 compares term recall, not just WER, before picking the default speech model.
- ✅ Quality plan added to `docs/plans/v1-plan.md` (transcript accuracy, depth labels, first-run download size, slow-device testing, Hinglish WER), with Phase 2, 3, 14, 17 and 18 entries. Specs that disagreed with the decisions were updated: ARCHITECTURE §5.3 (language once per lecture, junk filter, strict subject-word rule), PRD F-15 (no label when confidence is low), SECURITY §3.3 (COOP/COEP approved).
- ✅ Docs PR #3 (https://github.com/Krishna141414/kinora/pull/3): CI and Vercel preview green (`/` 200); approved and squash-merged by Krishna's OK (2026-12-15). Before the merge, two of Krishna's updates were added: COEP is `credentialless` first with `require-corp` only as the fallback; for the open Fast → Apex re-transcription question, Krishna's lean is a one-tap "Improve transcript" option (no silent re-run) that never overwrites Fix-a-word corrections.

### Phase 1 (Tech spikes): 2026-12-13 → 2026-12-15, done
Ran on `feat/phase-1-spikes`. Order: Vitest flake (45 min cap) → spikes A–G in `/lab`. Phase 0: PR #1 (https://github.com/Krishna141414/kinora/pull/1). Repo https://github.com/Krishna141414/kinora.

### After the Phase 0 merge (done by Krishna, 2026-12-11 → 12-13)
- GStack upgraded to 1.110.3.0.
- Branch `chore/phase-0-setup` deleted.
- GitHub "Automatically delete head branches" turned on.

### Phase 1 steps
| Step | What | Status |
|---|---|---|
| 1 | PROGRESS update (post-merge steps, clips) | ✅ 2026-12-13 |
| 2 | Vitest flake (45 min cap) | ✅ 2026-12-13, solved in ~10 min. Root cause: a lowercase drive letter in the working directory (VS Code opens the folder as `d:\…`) made Vitest load its runner twice. Reproduced 10/10 with a `d:\` cwd, 0/10 with `D:\`. Fix: `npm test` runs `scripts/vitest.mjs`, which upper-cases the drive letter first; now 0/10 either way, and from PowerShell. Raw `npx vitest` from a `d:\` terminal still hits it: use `npm test` |
| 3 | Plan: `docs/plans/phase-1-design.md` (how the spikes run, Krishna's GPU rules) + `docs/plans/phase-1.md` (10 tasks) | ✅ 2026-12-13, approved by Krishna |
| 4 | Spikes A–G in `/lab` (plan Tasks 2–9) | ✅ 2026-12-15, see the table below |
| 5 | `spike-results.md`, DECISIONS, CHANGELOG, SECURITY hosts, review, PR (plan Task 10) | ✅ 2026-12-15, PR #2 merged |

### Phase 1 spike status (updated 2026-12-14, Spikes D + E done)
Raw results live in `evals/private/spikes/` (gitignored). The working ledger, with every ruling and finding, is `.superpowers/sdd/phase-1/progress.md` (also gitignored, so the key numbers are copied here).

| Task / spike | Status | Numbers so far |
|---|---|---|
| 1 Lab harness (`/lab`, `scripts/lab/run.mjs`, `matrix.mjs`, NVIDIA guard, GPU/RAM safety stop) | ✅ | Guard sees RTX 5060 Laptop (WebGPU vendor `nvidia`, `blackwell`, shader-f16 yes) |
| 2 Spike A, speech models (WER, speed, Hinglish) | ✅ 2026-12-14, picks approved by Krishna | **Apex** accurate tier (WebGPU q4f16 577 MB, RTF 0.22, EN WER 0.127, clean Roman Hinglish); **Swift** fast tier + CPU fallback (GPU RTF 0.06–0.10 281 MB; WASM q8 RTF 0.16–0.49 102 MB, EN WER 0.147). Plain Whisper/turbo translate Hinglish into English; forcing `hi` loops in 3 of 5 models → always auto language. whisper-small WASM too slow (RTF 2.5, 10-min row skipped). No turbo / English-only mode in V1. Own Swift ONNX export is Phase 3's first step |
| 3 Spike B, decode, VAD, codecs | ✅ 2026-12-14 | Streaming decode 257 ms/audio-min. **VAD: Silero** (vad-web uninstalled). Pipeline dry run 0–600 s: Apex+Silero RTF 0.17, WER 0.144; Swift+Silero RTF 0.04, WER 0.135; no GPU memory growth over 24 windows. Silence test: Apex 1 junk token per gap, **Swift loops on silence (3342 words in 69 s)** → VAD gating + junk filter mandatory. Codecs: Firefox no HEVC |
| 4 Spike C, frames, OCR, CLIP | ✅ 2026-12-14. CLIP: **SigLIP-B16 everywhere**, approved (GPU P@5 0.69 vs clip-b32 0.58; WASM q8 522 ms/frame); MobileCLIP2 dropped (inference fails on fixed text length) | Frame check 11–19 ms. Change detection (hamming 8, MAD 12, 20 s gap, 2 s step): Recursion 5/5 slides exact; camera lecture keeps too many (1582/h), so camera video uses fixed 15 s sampling. OCR (Tesseract eng): grayscale + invert dark themes at native size → code/slide tag accuracy 0.60 → 0.71, CODECLIP 1016 → 660 ms/frame; upscale 1.5× worse (0.57, 2× slower). OCR useless on the 480p camera lecture (readable 2 %) |
| 5 Long-run session (53 min, memory, RTF) | ✅ 2026-12-14 (Turbo, charger) | Apex+Silero RTF 0.224, **GPU memory flat over 127 windows (no leak, Run 2 skipped)**, Chrome 3.3–3.6 GB flat. Full-file WER 0.234 → 0.180 with a loop/junk filter (loops at 20–30 and 40–50 min; Russian/Chinese misfires). Vision at 15 s: SigLIP 24 ms/frame, OCR 98 ms/frame but 3 % readable → skip OCR on camera video. Transcript rerun done (identical text; 143 clean timed segments in `evals/private/spikes/long/run1-segments.json`). OCR: automatic per-lecture skip (8 spread samples, < ~10 % readable) noted for Phase 3 |
| 6 Spike D, Hinglish search, spans | ✅ 2026-12-14. Krishna approved: **e5-small everywhere** (with `query: `/`passage: ` prefixes in one place), **RRF** instead of Orama hybrid, **no reranker**; depth-label fix + measurable fallback labels, query-word coverage and an fp16-vs-q8 Pack test moved to Phase 2 (`docs/plans/v1-plan.md`) | Hit@3 over 17 queries: keyword 0.65, +phonetic 0.71, **e5-small vector 0.94**, MiniLM vector 0.65, Orama hybrid+phon 0.82, RRF(e5 vector, kw+phon) 0.94, e5 + cross-encoder rerank 1.00 but 1.4–1.9 s/query on WASM. Orama's min-max hybrid hurts e5 (0.65). OCR-only `memo_cache` found. Negative: 0/10 methods return nothing (lecture really mentions BSTs) → Phase 2 needs a term-coverage "only mentioned" signal. Embedding 6–7 ms/window GPU, 148 WASM |
| 7 Spike E, subject words | ✅ 2026-12-14. Prompting unavailable (Transformers.js 4.3.2 ignores `prompt_ids`) → strict post-correction: multi-word ≤ 1 edit, single words exact key + < 3× in transcript, terms ≥ 4 letters | Plan rule: 52 wrong rewrites in SQL clips, 125 in long-algo. Strict rule: 6 right ("group buy"), 0 wrong in both. Apex term recall 0.68 → 0.76 EN, 0.67 → 0.75 Hinglish; Swift 0.75–0.88. SUM-as-"some" (14×) left to the phonetic search key + Fix a word. Medical terms (2026-12-15, MIT 9.04): 0–10 min has no terms (0 changes); 10–20 min recall Apex 0.13 → 0.19 (writes "ratna", "core tax"), Swift 0.50–0.56 → 0.56–0.63; 1 wrong "few" → fovea per transcript (+1 in long-algo). Rule tweaks proposed for Phase 2 |
| 8 Spike F, Slides PDF + Devanagari print | ✅ | Chrome print-to-PDF: Devanagari shaping + text layer correct. pdf-lib + fontkit: looks right but text layer in visual order, so images-only PDFs. Slides PDF: 20 pages in 0.7 s, 872 KB, no network. fontkit is lab-only; ask Krishna before it goes into the real feature |
| 9 Spike G, storage | ✅ re-run 2026-12-14 with long-algo's real data | **Real: 6.96 MB per lecture hour** (143 real segments, 256 windows, 214 frames with real 768-dim SigLIP vectors, no OCR/keyframes; Orama snapshot is half of it). Synthetic estimate was 12–15 MB/h (budget ≤ 30). Reopen → first result 45–46 ms. Orama `binary` snapshot crashes on a lecture-sized index ("Too deep objects"), so use `json` |
| 10 Results, decisions, PR | ✅ 2026-12-15, PR #2 reviewed by Krishna and squash-merged (`da79287`) | registry, CSP hosts, COOP/COEP 5.1×, privacy + secrets clean, build has no `/lab` |

### Phase 1 log (2026-12-14 → 12-15)
Tasks 1–9 done, Spike G re-run done, strict subject-word rule confirmed (DECISIONS). Nothing is running.
1. ✅ 2026-12-15 Medical subject words done (see `spike-results.md` Spike E → Medical terms).
2. ✅ **Task 10** (2026-12-15): ✅ summary + model registry in `spike-results.md`; ✅ ARCHITECTURE §6.1 table; ✅ SECURITY §3.1 hosts (`huggingface.co` + `*.hf.co`, no jsDelivr); ✅ COOP/COEP measured (isolated WASM 5.1× faster → §3.3 condition met, **needs Krishna's OK**); ✅ DECISIONS (COOP/COEP, CSP, Transformers.js pin, licences, frames/OCR, storage, PDFs, junk filter); ✅ CHANGELOG; ✅ privacy grep (40 transcript phrases, 0 hits) + secrets check (124 files clean); ✅ lint, typecheck, 106 tests, build (`out/` has only `/` and `/_not-found`, no lab code or ML libraries, 845 KB). `.gitattributes` already had `* text=auto eol=lf` since Phase 0 (the warnings came from Claude's edit scripts writing CRLF); nothing to change. ✅ GStack `/review` (inline, 0 critical, 1 informational auto-fixed: registry sizes are MiB; 4 gate hunks justified; outside voice not installed). ✅ PR #2 open (https://github.com/Krishna141414/kinora/pull/2); CI green. First Vercel preview failed type-check (`vitest` missing: Vercel installs only `apps/web`, like Phase 0's `typescript`) → `vitest` declared in `apps/web` devDependencies. ✅ Preview green: `/` 200, `/lab` 404. Krishna reviewed the PR, approved the COOP/COEP plan and the merge (2026-12-15).

### Background jobs (as of 2026-12-14)
| Job | State |
|---|---|
| Model prefetch (`prefetch-all.mjs`, run by Krishna) | ✅ 2026-12-14: all ASR (10/10), CLIP (3/3) and embedding (4/4) configs cached. MobileCLIP2 had failed all 3 passes because of a doubled `onnx/onnx/` path in our spike code; fixed and re-fetched by Claude (249 s) |
| Timed CLIP comparison (20 rows) | ✅ 2026-12-14, 15/15 rows OK for clip-b32 + SigLIP, 5/5 MobileCLIP2 rows failed (dropped). Results in `docs/spike-results.md` |
| Spike A matrix (`A.json`, 31 rows + 3 gap rows: Swift on long-algo, turbo on Hinglish) | ✅ 2026-12-14, all rows OK except row 28 skipped (whisper-small WASM too slow, Krishna's rule) |
| CLIP CPU check (SigLIP-B16 vs clip-b32, both WASM q8, 4 short clips + long-algo 0–600 s) | ✅ 2026-12-14: SigLIP 522 ms/frame vs clip-b32 160. Krishna then chose **SigLIP-B16 everywhere** (one model, Packs always compatible; model id stored, no mismatch flow in V1) |
| Task 3 leftovers: pipeline dry run + silence test (`B-pipeline.json`) | ✅ 2026-12-14 (first run discarded: test bugs, fixed in `b3a796f`) |
| Playwright Firefox 162 install | ✅ finished 2026-12-13 |
| MIT 9.04 lecture 1 `.mp4` + `.srt` (archive.org, curl) | ✅ finished 2026-12-13 (274 MB) |

**Downloads finished.** Spike A, CLIP and embeddings run from the cached lab profiles.

**Model licences so far:** whisper-* apache-2.0 · zero-stt-hinglish openrail · Silero VAD MIT · clip-vit-base-patch32 MIT · MobileCLIP2 **apple-amlr (likely can't ship if V2 is paid)** · SigLIP base apache-2.0 (Xenova card has no tag) · MiniLM-L12 / e5-small: check the base model cards in Task 6.

### Phase 1 test clips (`D:\kinora-test-clips\`, never copied into the repo)
| Clip | Content | Length | Video | Audio | Size |
|---|---|---|---|---|---|
| `GROUP BY.mp4` | SQL GROUP BY, English | 2:53 | H.264 1920×1194, 30 fps | AAC 48 kHz stereo | 202 MB |
| `GROUP BY HINGLISH.mp4` | same topic, Hinglish | 2:35 | H.264 1916×1198, 30 fps | AAC 48 kHz stereo | 180 MB |
| `CODECLIP.mp4` | code on screen | 5:02 | H.264 1918×1198, 30 fps | AAC 48 kHz stereo | 353 MB |
| `Recursion Recording.mp4` | Google Slides lecture | 1:41 | H.264 1848×1138, 30 fps | AAC 48 kHz stereo | 108 MB |
| `long-algo.mp4` | MIT 6.006 Lecture 1 | 53:21 | H.264 480×270, 29.97 fps (+ a 2nd `mp4v` video track Mediabunny can't decode) | AAC 48 kHz stereo | 116 MB |
| `long-algo.srt` | reference transcript for WER | ends 53:21, 1030 cues | — | — | 71 KB |

Probed with Mediabunny 1.66.7 in Node. All MP4. The "60-minute file" is 53 min, close enough for the memory test. Reference transcripts go only in `evals/private/`.

## Phase 0 steps (BUILD_PROMPT §Phase 0)

| Step | What | Status |
|---|---|---|
| 1 | Confirm pre-flight checklist (§0) | ✅ 2026-12-10, all 7 items confirmed by Krishna |
| 2 | Last30days research → `docs/research.md` | ✅ 2026-12-11. All 5 engine runs + 2–3 web searches per topic, cut to 15 findings |
| 3 | Scaffold monorepo (ARCHITECTURE §2) | ✅ 2026-12-11. `dev`, `build`, `lint`, `typecheck`, `test` all pass locally |
| 4 | `PROGRESS.md`, `DECISIONS.md`, `plans/`, `CHANGELOG.md`, `README.md`, `LICENSE` | ✅ 2026-12-11 |
| 5 | `.github/` issue form, PR template, CI | ✅ CI green on every PR #1 push |
| 6 | shadcn init + shadcn MCP | ✅ Krishna confirmed `/mcp` shows shadcn Connected |
| 7 | GitHub repo `Krishna141414/kinora` + push | ✅ public, 6 topics; all commits rewritten to the GitHub noreply email before the first push |
| 8 | Vercel project `kinora` (root `apps/web`) + preview deploy | ✅ Node 24.x, framework Next.js; preview READY (HTTP 200). Web Analytics enabled in the dashboard by Krishna; `@vercel/analytics` arrives in Phase 14 with the opt-out |
| 9 | Branch protection on `main` (after CI has run once) | ✅ PR + `lint · typecheck · test · build` required, branch up to date, admins included, no force-push/deletion, 0 approvals (solo) |
| 10 | `/superpowers:brainstorm` + `write-plan` → `docs/plans/v1-plan.md` | ✅ roadmap with gates, risks and a Review focus; early eval gate (option B) added to the docs |

## Done so far
- Pre-flight verified: Node v26.14.0, npm 11.21.3, Git 2.52, Python 3.12.10, gh 2.106 (logged in as `Krishna141414`), Vercel MCP logged in (`krishna141414`, Hobby). Chrome WebGPU hardware-accelerated on the RTX 5060; 2FA on for GitHub + Vercel.
- **transformers-js skill** installed globally by copying it from the `huggingface-skills` marketplace into `~/.claude/skills/transformers-js/` (the marketplace manifest only offers `hf-cli`, so `claude plugin install transformers-js@huggingface-skills` doesn't work).
- **Research** (`docs/research.md`): the biggest finding is an open Transformers.js bug where Whisper on WebGPU leaks GPU memory on every chunk when timestamps are on. Spike B now has to log GPU memory across the 60-minute file.
- **Approved items applied** (all logged in `docs/DECISIONS.md`): D1 (Lumen only for found moments), D2 (panel widths), D3 (phone layout reference), D4 (pre-paint settings in localStorage), D5 (high-contrast + forced-colours solid glass), Spike A device check (`powerPreference`, GPU log, integrated-GPU tip, `shader-f16`), LICENSE (MIT, Krishna Kushwah), secrets pre-commit check (tested: it blocked a staged `.env.local`), placeholder scripts, branch protection after the first CI run.
- **Scaffold:** npm workspaces (`apps/web`, `packages/core`, `packages/ml`, `apps/extension` README), strict `tsconfig.base.json`, Prettier, root ESLint flat config (boundaries, `react/no-danger`, jsx-a11y, no colour literals in `components/**`; all rules checked against deliberately bad files), Vitest projects, Next.js 16.5.1 static export, shadcn/ui (Radix, neutral placeholder palette until Phase 5).

- **PR #1 review** (GStack `/review`: security, testing, simplification, cross-cutting + edge-case audit): 19 findings, all real ones fixed. The big two: the `@kinora` npm scope belongs to a third party, so workspace deps now use `file:` paths; the secrets check skipped UTF-16 files and never ran in CI (now it decodes UTF-16 and CI runs `--all`). Plus: wider env/key/media blocking, full pattern + CLI tests, no `passWithNoTests`, web Vitest project, Dexie only in `lib/db`, colour rule on `app/**`, CI never cancels `main`, actions pinned to SHAs, one root Vitest config, no duplicate `shadcn`.

## Heads-ups noted (no decision needed)
- Visual screenshot baselines must be made on Linux in CI. Add an "update snapshots" CI job in Phase 5.
- Check Vercel's supported Node versions in step 8. If 26 isn't offered, Vercel builds with the newest it has, and CI stays on 26 (`.nvmrc`). `package.json` has no `engines` field on purpose, so Vercel won't refuse to build.
- Vercel may need its GitHub app authorised once (Krishna clicks).
- Phase 1 test clips arrived (table under "Now").
- Phase 5 (from the PR #1 review): start the `@theme` block with `--color-*: initial;` so Tailwind's built-in palette (`bg-blue-500`, `bg-white`) can't bypass the tokens; switch the `web` Vitest project to `happy-dom` when the first UI test lands.
- Phase 5 proposals from research (need Krishna's OK then): measure glass blur 22 px vs 16 px on an integrated GPU and a phone; add "no glass nested inside glass" to DESIGN_SYSTEM §6.4.

## Open issues
- Vercel's first build (from this branch, oddly marked production) failed because Vercel installs only the `apps/web` workspace, so root-level `typescript` was missing. Fixed by declaring `typescript` in `apps/web`. Nothing went live from the failed build.
- Same cause in Phase 1: the lab's `*.test.ts` files under `apps/web` need `vitest` types at `next build` time, so `vitest` is declared in `apps/web` too. Rule: anything `apps/web` code imports, test files included, must be in `apps/web/package.json`.
- Last30days: Reddit returned HTTP 403/429, and X/YouTube aren't configured, so research leaned on HN, dev.to, GitHub and the web.
