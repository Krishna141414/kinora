# Kinora V1 Implementation Plan (roadmap)

> **For agentic workers:** this is the phase-level roadmap. At the start of each phase, write its task-level plan in `docs/plans/phase-<n>.md` (BUILD_PROMPT §2 step 3) with superpowers:writing-plans, then build it with superpowers:executing-plans or superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** ship Kinora V1 = **the Chrome extension on YouTube + the website** (replan approved 2026-12-15, `docs/history/REPLAN_EXTENSION_FIRST.md`): search what was said, written on screen and shown in any YouTube lecture or own video file, list every moment with a depth label, play them all, in English, Hindi or Hinglish, 100% in the browser, free.

**Architecture:** a WXT Manifest V3 extension (`apps/extension`: side panel, offscreen document for models, content script on YouTube) and a Next.js static export (`apps/web`), both on top of pure logic (`packages/core`), an in-browser ML layer (`packages/ml`, Web Workers + Transformers.js on WebGPU with a WASM fallback), shared storage code (`packages/db`, Dexie, one database per origin) and the shared panel (`packages/ui`). Orama for search. No backend.

**Tech stack:** Next.js 16.5 · WXT 0.21 (pending install) · React 19.3 · TypeScript 5.9 · Tailwind 4.3 · shadcn/ui (Radix) · Transformers.js · Mediabunny + WebCodecs · Tesseract.js · Orama · Dexie · zustand · Comlink · Motion · GSAP + Lenis (landing only) · Vitest · Playwright.

**Spec:** `CLAUDE.md`, `BUILD_PROMPT.md` (order and per-phase steps), `docs/PRD.md` (features + acceptance criteria), `docs/DESIGN_SYSTEM.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/SECURITY.md`, `docs/CODE_STYLE.md`, `docs/TESTING.md`, `docs/research.md`, `docs/DECISIONS.md`. Where this roadmap and a spec disagree, the spec wins; fix this file.

## Global constraints
- No backend, no API routes, no paid APIs, no keys. Network: the site, Hugging Face model files, the YouTube player, Vercel Analytics page views. Enforced by CSP (Phase 13). The extension talks only to Hugging Face and the YouTube page it runs on.
- Never download YouTube video or audio; Listen mode and frame capture work only while the user watches, and store text/vectors, never media. The video file is never copied into IndexedDB.
- Static export: no dynamic route segments (`/app/lecture?id=…`).
- Heavy work (decode, VAD, ASR, OCR, CLIP, embeddings, indexing) only in Web Workers; no main-thread task > 200 ms.
- Models load only inside `/app`, `/lab` and the extension's offscreen document, never on `/` or inside YouTube's page. Model ids only from the registry, with pinned `revision`.
- Colours, radii, shadows, blur and springs only from `packages/ui/styles/` tokens; no colour literals in components on either surface (lint-enforced).
- Dexie changes only through new `version(n).upgrade()` with a migration test; Pack format changes bump `packFormat` and old Packs still open.
- Exact dependency versions; no major upgrades mid-phase; anything outside CLAUDE.md §7 needs Krishna's OK.
- Never commit to `main`; every phase merges through a PR with green CI and a checked Vercel preview. Branch protection requires the `lint · typecheck · test · build` check.
- **Search-quality gate from Phase 4:** `npm run eval:check` on any change touching search, ASR, OCR, CLIP, segmenting, spans or indexing; fail if Hit@3 or Recall@10 drops > 3 points (early baseline until Phase 15).
- Never show invented numbers. Never claim features that aren't built.
- Ponytail: Full for spikes/core/ml/storage/extension plumbing/tests/evals, OFF for anything visual (incl. every extension surface), Lighter for config/manifest/deploy/README.

## Review focus
Failure modes no single phase's "Done when" list fully covers, most likely to hurt a real user first. Each one names the phase whose tests must pin it.
1. **Long or heavy files on an ordinary laptop** (3-hour lecture, 4 GB MP4, integrated GPU or WASM only): processing must stay bounded in memory, keep going in a background tab and resume after a crash. Pinned in Phase 3 (orchestrator tests with a fake 3-hour stream) and Phase 16 (real 3-hour run on Fast/WASM).
2. **Mixed-script and messy queries** (Roman Hinglish with spelling variants, Devanagari, half-English like "join kaise lagate hai", typos, one-word queries): they should still find moments rather than show an empty state. Pinned in Phase 2 (phonetic pair tests + query pipeline tests) and the early eval set (Phase 3: said-hinglish + vague questions).
3. **Re-opening without the video** (file moved, renamed, Firefox/Safari with no file handles, a Pack on a phone): search, moments, transcript and revision sheet keep working; only playback asks for the file, and a wrong file is refused. Pinned in Phase 4 (re-link tests) and Phase 10 (Pack-on-phone e2e).
4. **Browser storage running out or being cleared** mid-processing or mid-import: no half-written lecture or Pack, and a clear message. Pinned in Phase 4 (quota-error tests on batched writes and Pack import, using fake-indexeddb) and Phase 9 (space check before processing).
5. **Hostile or broken input** (corrupt MP4, unsupported codec, malicious Pack, a 5 MB pasted transcript with odd formats): a clear error state with a Report button, never a blank screen, frozen tab or partial data. Pinned in Phase 2 (parser fixtures, linear time), Phase 4 (attack fixtures) and Phases 6/9 (error states).
6. **YouTube changes its page** (caption loading, transcript panel, progress bar classes, SPA navigation): the extension must fail with a clear message and fall back (transcript panel → Listen mode), never show stale results or break YouTube's controls. Pinned in Phase X (X1/X3 on real pages), Phase 7 (caption adapter + fake-YouTube e2e) and Phase 16 (real-YouTube matrix before release).

## Quality plan (known weak spots from Phase 1)
Approved by Krishna on 2026-12-15 (DECISIONS). Each weak spot Phase 1 measured is mapped to the phase that fixes or measures it. **Phase numbers updated by the 2026-12-15 replan** (old → new: 6–7 → 9 and 6, 8 → 6 and 10, 11 → 6 and 10, 14 → 13, 17 → 15, 18 → 16). Numbers come from `docs/spike-results.md`.

### 1. Transcript accuracy
Phase 1 showed: loops and junk tokens took long-algo's WER from 0.180 to 0.234; Swift invents thousands of words in silence; short windows sometimes come out in another script; Apex writes science words in a Hindi-flavoured spelling ("ratna" for retina).

| Fix | Phase |
|---|---|
| **Repeat/junk filter:** drop `nan`/`hah`/non-Latin-non-Devanagari runs, collapse 1–4-word phrases repeated > 3× in a row, clamp end ≥ start, VAD gating so silence never reaches the ASR. Also try decoder settings (repetition penalty, no-repeat n-gram, re-decode a window whose output compresses too well) | 3 |
| **Language detected once per lecture** on a longer stretch (the first ~60 s of speech), passed to every window only if it is `en`. Never force `hi`: it made 3 of 5 models loop in Spike A. Other-script output is dropped by the junk filter | 3 |
| **Strict subject words** (DECISIONS 2026-12-14) **plus the heard word ≥ 4 letters** (DECISIONS 2026-12-15). Every change kept for undo | 2 (rule), 3 (wired into ASR) |
| **Fix a word** (feature 13): the user fixes what the rules can't (SUM heard as "some", Apex's "ratna") | 6 (UI), 8 (extension), 10 (website) |
| **YouTube captions are often better than our ASR** (manual tracks): the extension reads them first and only falls back to Listen mode; Listen mode WER vs captions is measured | X (X4), 15 |
| **Own fine-tuned Hinglish Whisper** on Hugging Face | V3 |

### 2. Depth labels
Spike D: the prototype didn't separate EXPLAINED from MENTIONED reliably (two hand-labelled topics).

| Fix | Phase |
|---|---|
| Improved method (topic-segment boundaries, within-lecture score standing, no `?`/how/why cues), with the approved measurable fallback labels (SHOWN / MENTIONED / EXPLAINED rules) | 2 |
| Depth accuracy measured on the early labelled set; Krishna picks the method from the numbers | 3 |
| Depth accuracy on the full set, with a confusion matrix, published as measured | 15 |
| **Low label confidence → show the moment with no label**, never a wrong one. The moment still appears in All Moments and Play all; only the chip is left out. The confidence cut-off is set on the Phase 3 set and logged in DECISIONS; the unlabelled card state is designed with the moment card | 2 (confidence score), 3 (cut-off), 6 (UI) |

### 3. First-run download size
Everything at once is ~1.5 GB on a GPU laptop (Swift 281 + e5 235 + SigLIP 407 + Apex 577 MB, plus VAD and OCR), ~440 MB on CPU only.

| Fix | Phase |
|---|---|
| **Fast tier first:** Swift + Silero + e5 + OCR data (~525 MB on GPU, ~230 MB on CPU), so transcription and search start quickly. In the extension, caption lectures need only e5 for meaning search (keyword + sound-alike search work before any download) | 3 (download manager order), 6 (download screen component), 7 (extension onboarding), 9 (website) |
| **Per-origin downloads:** the extension and the website each download their own copy; onboarding says so with the size (replan §5) | 7, 9 |
| **SigLIP and the Accurate tier (Apex) download later, in the background.** Picture search turns on once SigLIP is in, for frames already kept. Whether a lecture that started on Fast is re-transcribed with Apex later stays **open for the Phase 3 plan**. Krishna's lean (2026-12-15): after the Phase 3 model comparison, prefer a one-tap **"Improve transcript"** option over a silent re-run, and **never overwrite Fix-a-word corrections** | 3, 7, 9 |
| **Progress screen with size and time left** (from the measured download speed), per model and in total | 6 (component), 7, 9 |
| **Resumable downloads:** finished files stay in the cache and are never fetched again; after a reload or a dropped connection, only unfinished files restart. Phase 3 checks whether a half-finished file can resume with HTTP Range requests from the Hugging Face CDN | 3 |
| **Search while processing** from the first minutes: windows are indexed as soon as they're transcribed (Listen mode: as soon as heard) | 3 (orchestrator), 6 (UI), 8, 9 |

### 4. Pre-launch real-user testing
All Phase 1 numbers come from one fast laptop (RTX 5060, 24 threads, fast network).

| Fix | Phase |
|---|---|
| Run the main flows (first visit + model download, add a video, process, search, Play all, reopen, Pack import) with Chrome DevTools **"Slow 4G"** network and **4–6× CPU throttling**, plus one **WASM-only (WebGPU off)** run and a **low-end laptop profile**, **in the extension on real YouTube lectures and on the website**. Record the timings (download time, time to first search result, processing RTF, Listen mode keeping pace, search latency) in `docs/feedback-v1.md` next to the normal-laptop numbers | 16 (manual matrix) |

### 5. Hinglish accuracy
No Hinglish WER exists yet: Phase 1 measured WER only on English (long-algo) and judged Hinglish output by reading it, because there is no Hinglish reference transcript.

| Fix | Phase |
|---|---|
| Krishna corrects one Hinglish transcript (~20 min of video) by hand; the eval reports a **real Hinglish WER** for Fast and Accurate, used in the README. The reference stays in `evals/private/` | 15 |

---

## Phase 1 — Tech spikes
**Depends on:** Phase 0 merged; Krishna's test clips (2 min EN, 2 min Hinglish, 2 min VS Code, 2 min slides, 60-min file).
**Goal:** prove ASR, long audio + VAD, OCR + CLIP, Hinglish search + spans, subject words, PDFs and storage size in `/lab` on Krishna's laptop and in WASM mode; pick every model.
**Gate:** `docs/spike-results.md` reviewed by Krishna; models chosen for both tiers with licences; 60-min file with bounded memory; Roman→Devanagari and picture queries work; a real explanation outranks a passing mention.
**Risks → fallbacks:**
- **Whisper WebGPU memory leak with timestamps** (research #1; open Transformers.js issues) → pin a version where GPU memory stays flat across 60 min; otherwise dispose the KV cache per chunk or recreate the pipeline every N chunks; worst case, Accurate tier uses a smaller model.
- Hinglish models lack ONNX/Transformers.js ports (research #9) → keep stock Whisper with `language: 'hi'` + subject words + phonetic post-correction; Hinglish fine-tune moves to V3 as planned.
- Laptop hands Chrome the integrated GPU → `powerPreference: 'high-performance'`, adapter log, user tip (ARCHITECTURE §6.2).
- Spans/depth prototype doesn't separate EXPLAINED from MENTIONED → tune features on the SQL lecture before Phase 2 freezes the config shape; if still weak, ship depth labels only where confidence is high (decide with Krishna).
- pdf-lib or print can't handle Devanagari → print path only for anything with Devanagari (already the plan); record the result.

## Phase 2 — `packages/core`
**Depends on:** Phase 1 model choices (embedding dims, phonetic findings).
**Goal:** all pure logic test-first: schemas, parsers, phonetic key, segmenting/windows, vocab, topics, search, moments, exporters, Pack schema, sanitisers.
**Gate:** coverage ≥ 90%; ≥ 40 phonetic pairs; ≥ 6 transcript fixtures; moments fixture labelled correctly in both sorts; a Node script searches a fixture lecture.
**Risks → fallbacks:**
- Roman ↔ Devanagari is lossy (research #11) → small override list for frequent words; test against a licensed transliteration pair set.
- Orama hybrid scoring doesn't combine well with the phonetic channel → keep weights in one config file; keyword-first then meaning merge as specified.
- Medical/physio vocab quality → built from a trusted public source, **MeSH (NLM)**, with the MeSH version, the source credit and the licence in the file; marked `"status": "sourced"`. No outside reviewer (Krishna, 2026-12-15).

**Added from Spike D (Krishna, 2026-12-14):**
- **Ranking:** RRF (k = 60) of keyword + phonetic BM25 and e5 vector rankings, not Orama's hybrid mode. Every e5 call goes through one embed function that adds `query: ` / `passage: ` (its unit test moved to Phase 3, where that function lives in `packages/ml`; Krishna, 2026-12-15).
- **Query-word coverage:** share of the query's content words (and their phonetic keys) found in a span. Used for "only mentioned" / "nothing matches" (Spike D's negative query "binary search tree deletion" matched real BST mentions in every method; "deletion" was never said) and for the MENTIONED label below.
- **Depth labels, improved method:** cut spans at topic changes; decide depth from how far a window's score stands out within its own lecture (not from min-max rescaled scores); drop `?`, "how" and "why" as teach cues. Re-check on the Phase 3 labelled set.
- **Depth labels, fallback** if the improved method still doesn't separate EXPLAINED from MENTIONED on the Phase 3 labelled set: switch to simpler, measurable labels.
  - **SHOWN:** the match comes only from on-screen text (OCR) or a picture (CLIP).
  - **MENTIONED:** a brief hit, few query words found (low query-word coverage), short span.
  - **EXPLAINED:** a long span with high query-word coverage and a sustained score across consecutive windows.
  - Thresholds are set on the Phase 3 labelled set and logged in DECISIONS. Krishna decides which method ships, from the numbers.
- ~~Lecture Pack compatibility test~~ → **moved to Phase 3** (needs the real e5 model; Krishna, 2026-12-15).

**Added from Spike E (Krishna, 2026-12-15):**
- **Subject words, port tweak:** besides the strict rule (term ≥ 4 letters, single words on an exact key match and < 3× in the transcript, multi-word within 1 edit), the **heard word must also be ≥ 4 letters**. It stops "few" → fovea (same phonetic key `fav`), the one wrong change in both the medical lecture and long-algo. Test it on the SQL clips, long-algo and MIT 9.04 and record the wrong-change count again. Spike E's two other proposals (plurals count as correct; a one-word term may match two heard words) are not approved yet: measure them in the same test and bring the numbers to Krishna.

**Added by the replan (2026-12-15), from the audit:**
- **YouTube caption parsers:** json3 (manual + auto tracks, appended/rolling events, newline-only events) and transcript-panel rows → speech segments; auto-caption cues without punctuation split on pauses/time.
- **Schemas:** Lecture `transcriptSource`, `captionTrack?`, `listenedRanges?`, optional `models.asr/vad/ocr`, YouTube refinement (video id required, no `file`); new error codes. **Pack:** YouTube Packs = index + video id only (no `thumbs/`, `slides/`).
- **Phonetic pairs:** ≥ 5 English technical words written in Devanagari (how Hindi auto-captions write them).
- **Fixtures:** a captions-only lecture for topics and moments (no screen data, no penalty).
- **Report sanitiser:** `surface` + extension version fields; YouTube ids stripped.

## Phase X — Extension spikes
**Depends on:** Phase 2 (parsers, search); Phase 1 lab model code.
**Goal:** prove the YouTube side in a dev-only WXT build: X1 caption reading on 20+ real lectures, X2 side panel + offscreen models (+ isolation for multi-threaded WASM), X3 dots + player control through SPA navigation/theater/fullscreen, X4 Listen mode at 1×/1.5×/2×, X5 frames on YouTube (decides features 5/6/8), X6 cache/storage/reopen, X7 Web Store + permission review. Results in `docs/spike-results.md` → "Extension spikes".
**Gate:** Krishna approves which YouTube features ship.
**Risks → fallbacks:**
- **Caption URLs need YouTube's proof-of-origin token** (research E1) → read the captions the player itself loads (MAIN-world hook); else the transcript panel; else Listen mode. If both caption methods fail on most videos, the extension leads with Listen mode and says so.
- **Listen mode can't keep pace on CPU at 2×** (research E10) → isolation for multi-threaded WASM (E5); suggest 1× or captions when behind.
- **Frames on YouTube are tainted/black or break rules** → features 5/6/8 stay website-only with the plain note.
- **WXT pre-1.0 breakage** → exact pin; upgrades only between phases; WXT is a build tool, so the runtime code stays plain MV3.

## Phase 3 — `packages/ml` + early eval gate
**Depends on:** Phases 1–2.
**Goal:** registry, device tiers, self-hosted runtimes, download manager, the five workers, orchestrator with checkpoints/resume/device-lost fallback, `FakeMlProvider`, `/lab` end-to-end run. **Plus the early eval gate:** export test clips, ~15 labelled questions (`evals/questions-early.jsonl`), TypeScript runner, early `evals/baseline.json`, real `eval` / `eval:check`.
**First step (Krishna, 2026-12-14):** convert `Oriserve/Whisper-Hindi2Hinglish-Swift` (Apache-2.0, whisper-base fine-tune) to ONNX ourselves (Optimum export, fp32 + q8, same layout as onnx-community Whisper repos), check its output matches the community port `Hirecentive-D3l/Whisper-Hindi2Hinglish-Swift-ONNX` @ 5f3742e on the Phase 1 clips (same text, WER within 0.01 on long-algo 0–600 s), publish it under our own HF account, and pin that revision in the registry. The third-party port is never shipped.
**Default model check (Krishna, 2026-12-15):** before fixing which tier is the default on GPU laptops, compare **term recall** (share of spoken technical terms written correctly, after subject-word correction) next to WER for Apex and Swift on English technical lectures: the SQL clips, long-algo and MIT 9.04 (10–20 min). On the medical lecture Apex's term recall was much lower than Swift's (0.19 vs up to 0.63; "ratna" for retina) even though Apex has the better English WER. Add one English-science query (e.g. "retina") to the early eval set to see whether search still finds Apex's spelling. Krishna picks the default from both numbers.
**Moved from Phase 2 (Krishna, 2026-12-15):** both need the real e5 model and the one embed function, which live here, not in `packages/core`.
- **e5 prefix test:** a unit test fails if a window or query is embedded without its `passage: ` / `query: ` prefix.
- **Lecture Pack compatibility test:** windows embedded on the GPU (e5 fp16) searched with CPU query vectors (e5 q8), and the reverse, vs same-dtype runs. Hit@3 / MRR must stay within the eval gate's 3 points; if not, embed with one dtype everywhere. The GPU half needs Turbo + charger.
**Added by the replan:** the workers also run in the extension's offscreen document (copy-runtime writes ORT/Tesseract into the extension too; progress hooks per host); a MediaStream audio source for Listen mode with playback-time stamps; a caption input path (segments → windows → embeddings → index, no ASR); the early eval set gets 2 questions on one YouTube caption lecture (exported by the Phase X build, kept in `evals/private/`).
**Gate:** 10-min video end to end with live events; the same pipeline in the extension's offscreen document; cancel leaks nothing, resume works; no task > 200 ms; WASM path works; ML coverage ≥ 80%; `eval:check` passes against the early baseline.
**Risks → fallbacks:**
- Node can't run the same embedding model as the browser for evals → use Transformers.js in Node with the same registry entry; if a model only runs in the browser, export embeddings from `/lab` with the lecture data.
- Background-tab throttling stalls processing → keep work in workers, use Wake Lock, show a background-tab notice; checkpoint after every chunk so nothing is lost.
- WebGPU device lost mid-run → `E_WEBGPU_LOST` path continues on WASM from the last checkpoint.
- Krishna's labelling time → ~1 hour; runner and baseline can land as soon as the questions exist, within Phase 3's PR.

## Phase 4 — `packages/db` storage + Lecture Packs
**Depends on:** Phases 2–3.
**Goal:** a shared `packages/db` (both origins): Dexie schema v1, repositories with batched writes (incl. lookup/upsert by YouTube video id), re-link flow, storage helpers, migration harness, Pack export/import in a worker with index rebuild and the YouTube Pack rules.
**Gate:** repository/migration/Pack tests green; reload keeps lectures; re-link via handle and picker; YouTube lecture found by video id; Pack round trip gives identical results; every attack fixture rejected; Security Auditor findings fixed; eval gate green.
**Risks → fallbacks:**
- Quota errors mid-write → batched writes in transactions so a failure rolls back the batch; space check before processing; `E_STORAGE_QUOTA` message.
- File System Access missing outside Chrome/Edge → one-time picker with name/size/lastModified + fingerprint check.
- Untrusted Pack data → zod at every boundary, size limits, never deserialize the index (rebuild).

## Phase 5 — Design system, logo, `packages/ui`, website shell (Ponytail OFF)
**Depends on:** Phase 0 shadcn init; every UI phase after it depends on it.
**Goal:** `packages/ui` with tokens, glass (incl. reduced-transparency, more-contrast and forced-colours fallbacks, also inside a Shadow DOM), motion tokens, fonts (website `next/font`, bundled files for the extension), theme without flash, restyled shadcn components, logo + `brand:export` (incl. extension icons), website shell, shared primitives, Playwright e2e + visual baselines in CI via a dev-only `/dev/ui` route.
**Gate:** tokens only; contrast report passing; glass + fallbacks correct; logo in all variants; no white flash; shell screenshots approved by Krishna.
**Risks → fallbacks:**
- Glass cost on integrated GPUs and phones (research #15) → keep the ≤ 4 layers rule; **ask Krishna** about the 22 vs 16 px blur test and a "no glass inside glass" rule.
- Visual baselines differ between Windows and Linux → baselines only from Linux CI; add an "update snapshots" CI job.
- Safari ignores `prefers-reduced-transparency` → default glass must pass contrast by itself; in-app setting is the Safari path (DESIGN_SYSTEM §6.1).
- One Tailwind/token setup consumed by Next (Turbopack plugin) and WXT (Vite) → prove both builds read `packages/ui/styles` in this phase, before the panel is built on it.

## Phases 6–11 — The panel, the extension, the website (Ponytail OFF for all UI)
Each depends on Phase 5 plus the phases named; each gate includes Hallmark audit, light + dark screenshots (website 1440/1280/390; extension panel 320/480 + the YouTube overlay), e2e + visual tests, and the eval gate when search code changes.

| Phase | Builds | Depends on | Main risk → fallback |
|---|---|---|---|
| 6 The Kinora panel (**the product**) | `PanelServices` + `PlayerAdapter` contracts, finder, All Moments, jump + Ctrl+F, Play all controller + pill, Topic Index, Sheet, Fix a word UI, Slides tab + CodeBlock, subject words picker, download screen, Pack sheets, at 320–480 px, against fakes | 5 | Ranking/depth labels feel wrong on real lectures → tune against the early eval set; never ship a depth label the eval says is mostly wrong. Panel too cramped at 320 px → two-line card layout designed first, not squeezed later |
| 7 Extension shell | Manifest/permissions, service worker router, side panel host, content script (caption adapter, page player, Shadow DOM dots/mini bar), offscreen document, onboarding + download, CI build + fake-YouTube e2e | X, 3, 4, 6 | YouTube page change mid-build → caption adapter isolated, fake page refreshed from real YouTube by hand |
| 8 Extension features | Search/moments/dots/Play all/Topics/Sheet/Subject words/Fix a word/Packs/Library/Listen mode (+ 5/6/8 if X5 passed), Security Auditor | 7 | Listen mode drift after seeks/ads → playback-time stamps from the content script; heard ranges replaced, not duplicated |
| 9 Website: Library + processing | Library bento, drop zone, before-processing sheet, processing view, resume, notify/keep-awake | 3, 4, 6 | Codec surprises (MKV, HEVC) → clear `E_CODEC_UNSUPPORTED` with a convert-to-MP4 guide; Notification/Wake Lock denied → work without them |
| 10 Website: workspace + screen features + Packs + phone | Layout, FileAdapter + player, timeline, Transcript tab, picture/slides/copy code wiring, Fix a word wiring, exports, Packs UI, phone layouts | 9 | CLIP false positives → score calibration (research #13); OCR errors → "best-effort copy" label; Devanagari print → browser print only; large Packs over WhatsApp → size shown up front |
| 11 Website YouTube paste mode | Link parsing, nocookie embed, transcript paste, YouTubeEmbedAdapter, embed-blocked message | 10 | Transcript copy format changes → parser fixtures + `.srt`/`.vtt` upload as a second path |

## Phase 12 — Landing, `/privacy`, Add to Chrome, sample lecture (Ponytail OFF)
**Depends on:** Phases 5, 6 (real components in the live frame), 8 (the extension to detect).
**Goal:** hero with "Add to Chrome" (switches when the extension is detected), scroll-scrub demo, bento with script morph, privacy and proof sections (proof hidden), FAQ, `/privacy` (also the extension's privacy policy), SEO, `build:sample` pipeline.
**Gate:** 60 fps effects with reduced-motion fallbacks; Lighthouse Perf ≥ 90, A11y ≥ 95, BP ≥ 95, SEO ≥ 95; screenshots approved.
**Risks → fallbacks:** landing JS budget (≤ 170 KB) blown by GSAP/Lenis → load them only on `/`, lazy; sample video still undecided → "Try the sample" stays hidden, demo content labelled "Demo"; copy leads with All Moments on YouTube, screen search and Hinglish, not privacy (research #8); wrong-button flash before detection → reserve the button width, decide within a second.

## Phase 13 — Trust: headers, CSP, COOP/COEP, extension CSP, analytics, Report a problem
**Depends on:** Phases 8–12 (all flows exist to test under CSP).
**Goal:** Report dialog (sanitised, both surfaces), Vercel Analytics with opt-out (website only), website CSP + headers with build-time hashes, the extension's final CSP (+ isolation if X2/X6 showed the gain), audits, "no content leaves" e2e on both surfaces.
**Gate:** zero CSP errors in every flow on a preview and in the unpacked extension; audits clean; Report URL contains nothing private.
**COOP/COEP (approved by Krishna, 2026-12-15):** `COOP: same-origin` + `COEP: credentialless` on `/app/**` only (Phase 1's original plan), never on website YouTube paste mode or the landing page (Phase 1: CPU transcription 5.1× faster when isolated). With the headers on, test on a preview that these still load: Hugging Face model downloads (`huggingface.co`, `*.hf.co`), the self-hosted ONNX Runtime and Tesseract files, and Vercel Analytics. `COEP: require-corp` is only the fallback, if `credentialless` causes a problem; test again after switching. Check `crossOriginIsolated === true` in Chrome; Firefox/Safari without `credentialless` run single-threaded, as today. **Extension:** isolation through the manifest's `cross_origin_embedder_policy` / `cross_origin_opener_policy` keys only if X2/X6 measured the gain and model downloads work with it.
**Risks → fallbacks:** CSP breaks model downloads or the YouTube embed → exact hosts from Spike A; COOP/COEP off on paste mode (DECISIONS 2026-12-15); test every flow on the preview, not just locally.

## Phase 14 — Tests + CI completion
**Depends on:** Phases 1–13.
**Goal:** every suite in TESTING §2–6 incl. the extension flows (§6.3), full visual matrix, axe, Lighthouse CI, `test:smoke` (incl. the extension on real YouTube), CI = TESTING §11.
**Gate:** CI green; a deliberately broken test fails CI; smoke test passes locally.
**Risks → fallbacks:** flaky e2e from real timing → `FakeMlProvider`, fixed data and dates, `animations: 'disabled'`; quarantine and fix rather than retry-until-green. Extension e2e flaky in headless Chromium → run it headed under xvfb in CI.

## Phase 15 — Evals (full set)
**Depends on:** Phases 8–11 (all search channels on both surfaces), Krishna's labelling (~2 hours for ~70 questions).
**Goal:** extend the Phase 3 runner to the full set (L1–L5, incl. YouTube caption lectures), `report.py`, ablation A–F, WER, Listen mode vs captions, caption read success rate, speed per tier; replace the early baseline; un-hide the landing proof with real numbers.
**Hinglish WER (Krishna, 2026-12-15):** Krishna corrects one Hinglish transcript by hand (~20 min of video) as the reference; the report gives a real Hinglish WER for Fast and Accurate, and the README uses it. The reference stays in `evals/private/`.
**Gate:** `evals/reports/v1.0.md` complete, with the Hinglish WER and the YouTube numbers; real numbers on the site, never rounded up.
**Risks → fallbacks:** sample lecture (L1) still undecided → run on L2–L5 first; numbers lower than hoped → publish them honestly and list fixes in `docs/v2-ideas.md`.

## Phase 16 — Polish, audits, real-world testing
**Depends on:** Phase 15.
**Goal:** Impeccable + SlopScan + Design Auditor on both surfaces, Vercel guidelines, keyboard and screen-reader pass, manual matrix (incl. forced Fast/WASM, a 3-hour lecture, the extension on real YouTube lectures with manual/auto/no captions, plus the main flows under DevTools "Slow 4G" + 4–6× CPU throttling, one WASM-only run and a low-end laptop profile, timings recorded; Quality plan §4), 3–5 real users (mostly through the extension), GStack `/qa`, Reality Checker against every PRD acceptance criterion.
**Gate:** every PRD V1 feature verified one by one, per surface; audits clean; feedback collected and key fixes merged.
**Risks → fallbacks:** real users find a core flow confusing → fix before ship even if it costs a week; push nice-to-haves to `docs/v2-ideas.md`.

## Phase 17 — Chrome Web Store
**Depends on:** Phase 16.
**Goal:** listing assets and text, permission justifications, privacy policy link and data disclosures, release zip; Krishna's Load-unpacked test, then the US$5 fee and submission; answer the review.
**Gate:** submitted and approved (or the open reviewer question recorded).
**Risks → fallbacks:** rejection for permissions or "remote code" (model downloads) → justification text ready, all JS/WASM bundled, `tabCapture` optional; resubmit from a `fix/` branch. The website release doesn't wait on the review.

## Phase 18 — Ship V1
**Depends on:** Phases 16–17.
**Goal:** global §9 checklist, production deploy, extension live in the store, `v1.0.0` tag + release, final README with diagram and eval numbers, launch drafts for Krishna, Dependabot.
**Gate:** production live at `usekinora.vercel.app`; the extension installs from the store; tag + release exist; README final.
**Risks → fallbacks:** production breaks after merge → Vercel instant rollback first, then fix on a branch; a bad extension release → re-upload the previous tagged build.

---

## Cross-phase risks to watch every phase
- **Context and scope creep:** one phase per branch; anything new goes to `docs/v2-ideas.md` unless Krishna approves it.
- **YouTube page drift:** any phase that touches the content script re-checks one real lecture by hand (Load unpacked) before its PR merges.
- **Dependency drift:** exact pins; Dependabot security updates only (Phase 18); Next/Transformers.js upgrades only between phases with a decision logged.
- **Vercel builds on Node 24, CI on Node 26:** if a build differs, reproduce on 24 locally before changing code.
- **Vitest flake (Phase 0):** solved in Phase 1 (lowercase drive letter → two Vitest instances; `npm test` goes through `scripts/vitest.mjs`). Always run tests with `npm test`, not bare `npx vitest`, on Windows.
