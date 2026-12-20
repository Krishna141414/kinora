# Phase X design: how the extension spikes run

> *What* each spike proves: BUILD_PROMPT.md §Phase X (+ ARCHITECTURE §11, SECURITY §10, research E1–E10). This file covers *how* they run on Krishna's laptop. Task plan: `docs/plans/phase-x.md`.

## Intent
Before building the real extension (Phases 7–8), prove on real YouTube pages that Kinora can: read captions the player loads, run the models in an offscreen document, put dots on YouTube's progress bar and control the player, transcribe a caption-less video while it plays (Listen mode), grab readable frames, cache models and lectures in the extension's origin, and pass the Web Store rules. The numbers decide the caption chain, where models run, whether cross-origin isolation is worth it, the final permission list, and whether features 5/6/8 (picture search, Slides PDF, Copy code) ship on YouTube.

## Goals / non-goals / anti-goals
- **Goals:** numbers for X1–X7 (X1 on 27 lectures); one YouTube lecture searchable from its captions in the dev build with moments seeking the video; Listen mode transcribing a caption-less video with the audio still audible; a verdict per ⚠️ feature for Krishna to approve.
- **Non-goals:** production code or looks. Spike code lives in `apps/extension/entrypoints/lab*` and is rewritten in Phases 3, 7 and 8. The lab dots and panel are plain markers and buttons: they test placement and behaviour, not the Lumen design (Phase 5–7).
- **Anti-goals:** downloading any YouTube video or audio; caption text or YouTube frames in git; numbers from the Intel GPU; a lab entrypoint in a release build; automating YouTube beyond what one person watching does (no bulk crawling: 27 lectures, each opened a few times).

## Approaches considered
| | Approach | Trade-off | Picked |
|---|---|---|---|
| **a** | Claude drives **Krishna's installed Chrome 158** through Playwright, loading the unpacked dev build with the DevTools command `Extensions.loadUnpacked` (flag `--enable-unsafe-extension-debugging`); short manual checks by Krishna where a real click is needed | Keeps the exe that has the NVIDIA "High performance" setting; the probe on 2026-12-16 loaded an extension and saw `nvidia / blackwell` from an extension page | ✅ Krishna, 2026-12-16 |
| b | Playwright's bundled Chromium with `--load-extension` (the documented way) | Needs its own Windows Graphics setting; not the browser users have | — |
| c | Krishna loads the build by hand and clicks through every spike | Hours of his time, mostly waiting | — |

## Decided by Krishna (2026-12-16)
- Same rules as Phase 1: installed Chrome, **headed**, separate temporary profile, never his real profile; the **WebGPU adapter is logged at the start of every run** and the run stops if it isn't the NVIDIA GPU.
- Logged out of YouTube in the lab profile.
- **Automated Listen runs use Chrome's test flags** `--auto-accept-this-tab-capture` + `--allowlisted-extension-id=<lab id>` so no click is needed; **Krishna does one real permission prompt by hand**, plus the toolbar-icon and keyboard-shortcut checks (neither can be clicked by automation).
- **X1 lecture set** from his channel list (table below), 20+ videos covering manual vs auto captions, Hindi auto captions in Devanagari, Hinglish, ≥ 2 with no captions, ≥ 2 over 2 hours, a live-stream recording and chapters. Krishna sees the list before any X1 run.
- Caption text and anything else copied from YouTube stays in `evals/private/spikes/extension/` (gitignored).
- **Remind Krishna before anything that needs Turbo + charger, and wait for his "go".**
- Update PROGRESS and commit after each step; long jobs run in the background (no polling); stop at a safe point if the usage limit gets close.

## X1 lecture set (checked 2026-12-16: metadata only, video streams blocked, no caption text fetched)
"Tracks" = the caption tracks the player offers (`manual` = uploaded, `auto` = YouTube's speech recognition). Hindi `auto` tracks are written in Devanagari.

| # | Channel | Video (id) | Length | Tracks | Covers |
|---|---|---|---|---|---|
| 1 | CodeWithHarry | SQL Full Course in Hindi (`yE6tIle64tU`) | 3:57:54 | en manual, hi manual, hi auto | > 2 h, Hinglish, chapters, manual vs auto on one video |
| 2 | CodeWithHarry | Learn Python in Hindi in one video (`qHJjMvHLJdg`) | 1:00:15 | hi auto | Hindi auto (Devanagari), chapters |
| 3 | Apna College | SQL one shot (`hlGoQC332VM`) | 3:16:14 | hi auto | > 2 h, Hinglish, chapters |
| 4 | CampusX | Types of Machine Learning (`81ymPYEtFOw`) | 27:42 | bn auto, hi auto | a wrong-language auto track next to the right one |
| 5 | CampusX | Docker for Machine Learning (`GToyQTGDOS4`) | 1:26:45 | en-US auto, hi auto | two auto tracks: which one is the spoken language? |
| 6 | Gate Smashers | Lec-33 All normal forms (`EGEwkad_llA`) | 11:15 | en manual, hi auto | Hindi speech with an English manual track |
| 7 | Gate Smashers | Lec-25 First normal form in Hindi (`NlgZy30Dv9A`) | 8:29 | en manual only | Hindi speech, only an English manual track |
| 8 | Krish Naik Hindi | Decision Tree in Hindi (`ynTCUngbFHA`) | 34:17 | hi auto | Hinglish ML, chapters |
| 9 | Abdul Bari | 4.3 Matrix Chain Multiplication (`prx1psByp7U`) | 23:00 | en auto | Indian-accent English, auto |
| 10 | Abdul Bari | 4.7 Traveling Salesperson (`XaXsJJh-Q5Y`) | 15:25 | **none** | no captions #1 |
| 11 | Abdul Bari | Merge Sort – Hindi (`zXhWPrMLXGo`) | 16:38 | hi auto | Hindi auto |
| 12 | takeUforward | Re 1. Introduction to Recursion (`yVdKa8dnKiE`) | 22:46 | en auto | Indian-accent English, auto |
| 13 | takeUforward | Recursion Explained from Scratch (`eAN5rFF53dA`) | 52:18 | 21 auto tracks | many auto tracks (likely auto-dubbing): pick the right one |
| 14 | NPTEL (nptelhrd) | Lecture 1 Intro to DSA (`zWg7U0OEAoE`) | 53:31 | en manual | Indian-accent English, manual |
| 15 | NPTEL-NOC IITM | Machine Learning in Hindi, course intro (`O9Tjcc0Dm-E`) | 8:30 | hi auto | Hindi auto |
| 16 | MIT OpenCourseWare | 6.006 Lecture 1 (`HtSuA80QTyo`) | 53:22 | en manual + auto, 11 others | many manual translations |
| 17 | MIT OpenCourseWare | 2. Data Structures and Dynamic Arrays (`CHhwJjR0mZA`) | 50:18 | en manual + auto, uk manual | English manual, international |
| 18 | freeCodeCamp | Data Structures – Full Course (`zg9ih6SVACc`) | 2:59:26 | en manual + auto | freeCodeCamp 2–3 h |
| 19 | CS50 | CS50x Lecture 2 – Arrays (`h5Gc1n8ZuU8`) | 2:25:35 | en manual + auto | > 2 h, chapters |
| 20 | CS50 | CS50x 2025 – Artificial Intelligence (`1HuD2ryeOLg`) | 56:01 | en manual + auto | **live-stream recording**, chapters |
| 21 | Physics Wallah | Vector one shot (`3kuTzqEPQ18`) | 1:08:29 | **none** | no captions #2 (Hindi) |
| 22 | Physics Wallah | Laws of Motion one shot (`8THKAHMMwY8`) | 1:19:08 | **none** | no captions #3 (Hindi) |
| 23 | Physics Wallah Foundation | Project 45 Biology – Life Processes (`klwW5v4QTJo`) | 1:49:15 | hi auto | live-stream recording, non-CS Hindi |
| 24 | Khan Academy (medicine) | Cell membrane introduction (`QpcACa39YtA`) | 8:52 | en manual + auto, 6 manual translations | non-CS English, manual |
| 25 | Khan Academy India | Bernoulli's equation (Hindi) (`hA-4Sk4WlaQ`) | 19:00 | hi auto | non-CS Hindi |
| 26 | Ninja Nerd | Diuretics (`1MLUQPS_71A`) | 2:36:08 | en auto | long medical, > 2 h, chapters |
| 27 | Ninja Nerd | Cardiovascular – Cardiac Cycle (`xamYVlNF5Zo`) | 23:59 | en manual + auto | medical, manual |

Totals: 3 with no captions, 5 over 2 hours, 2 live recordings, 9 with chapters, 12 with Hindi auto tracks. YouTube's "auto-translate" (a translated track the player makes on request) is tried on #16 and #24.

## How each spike runs (Claude's calls; correct any of them)

### Setup
1. **`apps/extension` = workspace `@kinora/extension`**, WXT **0.21.5** exact. `wxt.config.ts` sets the manifest (MV3, permissions per spike, `minimum_chrome_version` from the APIs used). `.gitignore` gains `.output/`, `.wxt/`, `*.zip`, `*.crx`. Root scripts: `dev:extension` (WXT dev with its own browser runner **off**, because branded Chrome ignores `--load-extension`; our lab driver loads the build), `build:extension:lab`.
2. **Lab pages are plain TypeScript, no React.** They are buttons that print JSON; React arrives with the real panel in Phase 7, so **`@wxt-dev/module-react` is installed in Phase 7, not now** (a change to the Setup line in BUILD_PROMPT, flagged here for Krishna).
3. **Entrypoints, all prefixed `lab`:** `lab.sidepanel/` (the panel), `lab-offscreen/` (unlisted page that becomes the offscreen document), `lab-youtube.content.ts` (isolated world on `youtube.com/watch*`), `lab-hook.ts` (unlisted script injected into the page's MAIN world), and `background.ts` (service worker: Phase X only routes lab messages; Phase 7 rewrites it). Release builds: `filterEntrypoints` drops every `lab*` entry when the mode is `production`, and a check fails the build if a `lab` file reaches the production output (like the website's `/lab` 404 check).
4. **Phase 1 lab code is reused, not copied:** the extension's lab entrypoints import `apps/web/app/lab/**` (audio decode/resample, VAD, ASR worker, dHash, OCR, SigLIP, WER) through a lab-only Vite alias, with an ESLint boundary exception limited to `apps/extension/entrypoints/lab*`. Phase 3 replaces these imports with `packages/ml`. Search uses `packages/core` (parsers, windows, index, moments) directly.
5. **No remote code from day one:** ONNX Runtime's WASM files and the Tesseract worker/core/`eng` data are copied into the extension's `public/` at build time and pointed to locally (the website lab loaded them from jsDelivr, which an extension may not do). Model weights come from Hugging Face at the pinned revisions in `spike-results.md`.
6. **Lab driver `scripts/lab/ext.mjs`** (Node + Playwright): builds the extension, launches installed Chrome headed with a persistent lab profile (`D:\kinora-lab\profiles\kinora-ext-lab-chrome`; moved out of Temp 2026-12-20), loads the build with `Extensions.loadUnpacked`, runs the **GPU guard** (adapter vendor/architecture/`shader-f16` from the offscreen document, stop if not `nvidia`), samples `nvidia-smi` + Chrome memory with the Phase 1 safety stop (GPU > 7,600 MiB or Chrome > 10 GB), drives one spike, and writes JSON to `evals/private/spikes/extension/`. The extension id comes from the build path, so it stays the same across runs and the model cache survives (X6 checks this). The GPU guard and monitor code is shared with `scripts/lab/run.mjs`, not duplicated.
7. **Messaging in the lab:** small typed messages through `chrome.runtime` (panel ⇄ service worker ⇄ content script ⇄ offscreen); bulk data between extension pages (audio, frames, index) goes through a `BroadcastChannel` (same extension origin, structured clone), because `chrome.runtime` messages are JSON only. zod validation is Phase 7's job (ARCHITECTURE §11.3); the lab checks `sender.id` only.

### X1 — Caption reading (27 lectures)
- **Method 1, player-loaded captions:** `lab-hook.ts` (MAIN world, started by the content script at `document_start`) wraps `fetch` and `XMLHttpRequest` and **observes** responses whose path is `/api/timedtext` (the player's own request, carrying YouTube's token); it posts the body to the content script through `window.postMessage` with a per-page random token. If the player hasn't loaded captions, the hook turns them on through the player (`movie_player` captions options: read the track list, pick a track, set it) and restores the user's setting afterwards. It never makes a request.
- **Method 2, transcript panel:** the content script opens "Show transcript", reads the rows (time + text), scrolls if the list is virtualised, then closes the panel.
- **Every video runs both methods separately** (not only as fallback), so each gets its own success rate. Per video and method: success, time to text, cue count vs duration, track chosen (kind, language), Devanagari vs Roman share, chapters seen, and the parse result through `packages/core` (`parseJson3` / `parsePanelRows` → segments → windows). Track choice follows ARCHITECTURE §11.2 (manual over auto, the spoken language over translations); cases #4, #5, #6, #7, #13 record which track the rule picks and whether it's the right one (Claude judges from the text of each candidate track against the spoken language the channel uses; Krishna spot-checks those 5 by listening for 30 s).
- If YouTube shows a sign-in wall, a "confirm you're not a bot" check or a consent page in the lab profile, the run stops and Claude tells Krishna (no workaround).
- **Research E1 check, once, lab only:** on 3 videos the MAIN-world hook re-requests the caption URL from the player data without YouTube's token and records whether the body is empty. This is the only request Kinora's code ever makes to YouTube's caption endpoint, it exists only to confirm we never need to, and it is not in any later build.
- **SPA navigation:** 6 videos opened one after another inside YouTube (clicking links, no reload). Checks: the new video's captions arrive, nothing from the previous video leaks in, the hook survives.
- Raw JSON (with the caption text) → `evals/private/spikes/extension/X1/`; `spike-results.md` gets the numbers table only.

### X2 — Side panel + models
- Panel opens from the toolbar icon (`setPanelBehavior({ openPanelOnActionClick: true })`) and a keyboard shortcut (`commands`, proposed `Alt+Shift+K`), enabled only on YouTube watch tabs: **checked by Krishna by hand** (2 minutes). Automated runs open the panel page as a tab (same extension origin, same WebGPU access).
- In the **offscreen document** (reasons `WORKERS` + `USER_MEDIA`) and, for comparison, in the panel page: WebGPU adapter, load time of Swift (community port, WebGPU fp32 and WASM q8) and e5-small, transcription of a 2-minute clip (`GROUP BY.mp4`, the Phase 1 clip; the panel stores it in the extension's IndexedDB, the offscreen document reads it), RTF vs Phase 1's tab numbers.
- **Panel closed mid-job:** start a 10-minute transcription, close the panel, reopen it after a minute: the job must have kept going in the offscreen document.
- **Cross-origin isolation:** a second build with the manifest's `cross_origin_embedder_policy` + `cross_origin_opener_policy`; check `crossOriginIsolated` in the offscreen document, multi-threaded WASM RTF vs single-threaded (Phase 1: 5.1× on the website), and whether Hugging Face downloads and the YouTube content script still work.

### X3 — Dots + player control
- The content script puts lab dots for real moments (from an X1 lecture searched with `packages/core`) on YouTube's progress bar inside a Shadow DOM (WXT `createShadowRootUi`), and seeks/plays/pauses the page's `<video>`.
- Checks on 3 lectures: dots stay aligned through SPA navigation (old dots removed), theater mode, fullscreen, an ad (we're logged out, so some videos play one), the hover-expanded bar, window resize; seek accuracy (asked time vs `currentTime`); no YouTube controls broken; our content script's main-thread time (long tasks > 50 ms counted). Screenshots go to `evals/private/` (they contain YouTube frames).
- **End-to-end check (Done-when 2):** lecture #14 (NPTEL, manual) and #1 (CodeWithHarry, Hindi auto) become searchable in the panel from their captions (keyword + phonetic at once, e5 meaning search when loaded), and clicking a moment seeks the video.

### X4 — Listen mode
- Flow: panel "Listen" → `chrome.permissions.request({ permissions: ['tabCapture'] })` (optional permission) → service worker `tabCapture.getMediaStreamId({ targetTabId })` → offscreen `getUserMedia` (tab audio + video) → **audio played back through an `AudioContext`** so the tab stays audible → 16 kHz mono → Silero VAD → Swift / Apex. The content script sends the video's `currentTime`, `playbackRate` and paused state every 250 ms so each heard stretch maps to video time; a stretch heard twice replaces the old text.
- Measured: does the stream id work from a **side-panel click** after the user has opened the panel with the icon, or only from a direct icon/shortcut press (decides whether `activeTab` is needed)? Real permission prompt: Krishna, once, by hand.
- **Runs (in the Turbo session):** lecture #14 (English, manual captions) 10 min at **1×, 1.5×, 2×** with Swift WebGPU; Apex WebGPU at 1× and 2×; Swift **WASM** at 1× and 2× (single-threaded, and multi-threaded if X2's isolation works); lecture #1 (Hinglish, Hindi manual + auto) 10 min at 1× with Swift and Apex. Per run: RTF, lag behind playback, keeps pace yes/no, GPU memory, audio audible throughout (a level meter on the played-back signal), WER vs the video's own manual captions (from X1's private JSON, Phase 1's WER code).
- **Handling:** seek back 60 s, pause 30 s, change speed mid-run, an ad, panel closed and reopened: heard ranges correct, no duplicate text.
- **Done-when 3:** lecture #21 (Physics Wallah, no captions) 10 min in Listen mode becomes searchable in the panel.

### X5 — Frames on YouTube
- Two sources, both while the video plays: (a) the page `<video>` drawn onto a canvas by the content script (small dHash per frame there; only changed frames are sent on, as JPEG, to the offscreen document); (b) the video track of the X4 tab-capture stream, read in the offscreen document. Then change detection → Tesseract OCR → SigLIP, reusing Phase 1's thresholds.
- Checks: canvas taint or black frames (one known DRM video, a free-with-ads film, picked at run time); quality levels 360p/480p/720p/1080p (set through the player) on 3 screen-heavy lectures (#1 code, #19 slides + code, #18 diagrams) → OCR readable % and SigLIP picture queries vs Phase 1; frames/s and cost per frame; does our work stall playback (dropped frames from `getVideoPlaybackQuality`).
- **Verdict per feature** (5 picture search, 6 Slides PDF, 8 Copy code), rule approved by Krishna (2026-12-16): ships on YouTube if frames come through on ≥ 90 % of the non-DRM test videos, OCR readable % at 720p is at least Phase 1's level, playback doesn't stall at 1×, DRM fails cleanly, **and the laptop stays usable while watching** (Krishna's condition): CPU and GPU load recorded (Chrome CPU % from Windows counters, `nvidia-smi` utilisation), fan/heat spikes noted (GPU temperature from `nvidia-smi`; Krishna reports audible fan), no noticeable lag in YouTube (dropped frames, our long tasks) or in another open tab (a second tab's frame timing is sampled). If it is too heavy at 1×, the run tries lighter settings (longer frame interval, OCR only on changed frames, SigLIP on WASM or skipped) and records what would be acceptable. Otherwise the panel shows its plain "not on YouTube" note.

### X6 — Storage + cache
- Model cache in the extension origin: first-download sizes/times, then **Chrome closed and reopened** with the same profile: zero model bytes re-downloaded (counted from the network log).
- Dexie in the extension origin (a lab table; the real schema is Phase 4): save an X1 lecture's segments/windows/index snapshot keyed by video id → reopen the video → time to first search result (Phase 1 website: 45 ms). `navigator.storage.estimate()` and `persist()` in the extension; whether `unlimitedStorage` is needed for ~2 GB of models plus a library.

### X7 — Web Store + permissions review (desk work, no browser)
- Final permission list with a one-line justification each (from what X1–X6 actually used), `tabCapture` confirmed optional, no `activeTab`/`tabs`/`scripting` unless a spike proved it necessary.
- No remote code: scan the release-mode build for script/WASM URLs outside the package. CSP as SECURITY §10. Single-purpose statement. Privacy answers dry-run (Chrome Web Store data-use form: nothing collected). YouTube Terms risk re-read against what the spikes actually do.
- Output: a **draft `CHROMEWEBSTORE.md`** (permissions justification + privacy sections only, per the `chrome-extensions` skill; Phase 17 completes it) and the X7 table in `spike-results.md`.

### Order and the Turbo session
Setup → X1 → X3 + end-to-end search → X2 → X6 → **Turbo session (X4 + X5, about 2 hours; Krishna's "go" first)** → Krishna's manual checks (icon, shortcut, real permission prompt; about 5 minutes) → X7 → results, DECISIONS, review, PR. X1, X3 and the short X2/X6 runs are light (no Turbo needed); the driver still logs the adapter on every run.

## Output
`docs/spike-results.md` → new "Extension spikes" section (a table per spike), DECISIONS (caption chain, model context, isolation, permission list, ⚠️ feature verdicts, React module timing), research updates if anything changed, CHANGELOG, PROGRESS after every step.

## Left to the builder
Exact player option names for captions and quality (read from the live page), the transcript panel's selectors, the hook's message format, the lab panel layout, Tesseract/ORT file copy mechanics, which film is the DRM test.
