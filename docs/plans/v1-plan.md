# Kinora V1 Implementation Plan (roadmap)

> **For agentic workers:** this is the phase-level roadmap. At the start of each phase, write its task-level plan in `docs/plans/phase-<n>.md` (BUILD_PROMPT §2 step 3) with superpowers:writing-plans, then build it with superpowers:executing-plans or superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** ship Kinora V1: search what was said, written on screen and shown in any video, list every moment with a depth label, play them all, in English, Hindi or Hinglish, 100% in the browser, free.

**Architecture:** a Next.js static export (`apps/web`) on top of pure logic (`packages/core`) and an in-browser ML layer (`packages/ml`, Web Workers + Transformers.js on WebGPU with a WASM fallback), with Dexie for storage and Orama for hybrid search. No backend.

**Tech stack:** Next.js 16.5 · React 19.3 · TypeScript 5.9 · Tailwind 4.3 · shadcn/ui (Radix) · Transformers.js · Mediabunny + WebCodecs · Tesseract.js · Orama · Dexie · zustand · Comlink · Motion · GSAP + Lenis (landing only) · Vitest · Playwright.

**Spec:** `CLAUDE.md`, `BUILD_PROMPT.md` (order and per-phase steps), `docs/PRD.md` (features + acceptance criteria), `docs/DESIGN_SYSTEM.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/SECURITY.md`, `docs/CODE_STYLE.md`, `docs/TESTING.md`, `docs/research.md`, `docs/DECISIONS.md`. Where this roadmap and a spec disagree, the spec wins; fix this file.

## Global constraints
- No backend, no API routes, no paid APIs, no keys. Network: the site, Hugging Face model files, the YouTube player, Vercel Analytics page views. Enforced by CSP (Phase 14).
- Never download YouTube video or audio. The video file is never copied into IndexedDB.
- Static export: no dynamic route segments (`/app/lecture?id=…`).
- Heavy work (decode, VAD, ASR, OCR, CLIP, embeddings, indexing) only in Web Workers; no main-thread task > 200 ms.
- Models load only inside `/app` and `/lab`, never on `/`. Model ids only from the registry, with pinned `revision`.
- Colours, radii, shadows, blur and springs only from `apps/web/styles/` tokens; no colour literals in `components/**` (lint-enforced).
- Dexie changes only through new `version(n).upgrade()` with a migration test; Pack format changes bump `packFormat` and old Packs still open.
- Exact dependency versions; no major upgrades mid-phase; anything outside CLAUDE.md §7 needs Krishna's OK.
- Never commit to `main`; every phase merges through a PR with green CI and a checked Vercel preview. Branch protection requires the `lint · typecheck · test · build` check.
- **Search-quality gate from Phase 4:** `npm run eval:check` on any change touching search, ASR, OCR, CLIP, segmenting, spans or indexing; fail if Hit@3 or Recall@10 drops > 3 points (early baseline until Phase 17).
- Never show invented numbers. Never claim features that aren't built.
- Ponytail: Full for spikes/core/ml/storage/tests/evals, OFF for anything visual, Lighter for config/deploy/README.

## Review focus
Failure modes no single phase's "Done when" list fully covers, most likely to hurt a real user first. Each one names the phase whose tests must pin it.
1. **Long or heavy files on an ordinary laptop** (3-hour lecture, 4 GB MP4, integrated GPU or WASM only): processing must stay bounded in memory, keep going in a background tab and resume after a crash. Pinned in Phase 3 (orchestrator tests with a fake 3-hour stream) and Phase 18 (real 3-hour run on Fast/WASM).
2. **Mixed-script and messy queries** (Roman Hinglish with spelling variants, Devanagari, half-English like "join kaise lagate hai", typos, one-word queries): they should still find moments rather than show an empty state. Pinned in Phase 2 (phonetic pair tests + query pipeline tests) and the early eval set (Phase 3: said-hinglish + vague questions).
3. **Re-opening without the video** (file moved, renamed, Firefox/Safari with no file handles, a Pack on a phone): search, moments, transcript and revision sheet keep working; only playback asks for the file, and a wrong file is refused. Pinned in Phase 4 (re-link tests) and Phase 13 (Pack-on-phone e2e).
4. **Browser storage running out or being cleared** mid-processing or mid-import: no half-written lecture or Pack, and a clear message. Pinned in Phase 4 (quota-error tests on batched writes and Pack import, using fake-indexeddb) and Phase 6 (space check before processing).
5. **Hostile or broken input** (corrupt MP4, unsupported codec, malicious Pack, a 5 MB pasted transcript with odd formats): a clear error state with a Report button, never a blank screen, frozen tab or partial data. Pinned in Phase 2 (parser fixtures, linear time), Phase 4 (attack fixtures) and Phase 7 (error states).

## Quality plan (known weak spots from Phase 1)
Approved by Krishna on 2026-12-15 (DECISIONS). Each weak spot Phase 1 measured is mapped to the phase that fixes or measures it. Numbers come from `docs/spike-results.md`.

### 1. Transcript accuracy
Phase 1 showed: loops and junk tokens took long-algo's WER from 0.180 to 0.234; Swift invents thousands of words in silence; short windows sometimes come out in another script; Apex writes science words in a Hindi-flavoured spelling ("ratna" for retina).

| Fix | Phase |
|---|---|
| **Repeat/junk filter:** drop `nan`/`hah`/non-Latin-non-Devanagari runs, collapse 1–4-word phrases repeated > 3× in a row, clamp end ≥ start, VAD gating so silence never reaches the ASR. Also try decoder settings (repetition penalty, no-repeat n-gram, re-decode a window whose output compresses too well) | 3 |
| **Language detected once per lecture** on a longer stretch (the first ~60 s of speech), passed to every window only if it is `en`. Never force `hi`: it made 3 of 5 models loop in Spike A. Other-script output is dropped by the junk filter | 3 |
| **Strict subject words** (DECISIONS 2026-12-14) **plus the heard word ≥ 4 letters** (DECISIONS 2026-12-15). Every change kept for undo | 2 (rule), 3 (wired into ASR) |
| **Fix a word** (feature 13): the user fixes what the rules can't (SUM heard as "some", Apex's "ratna") | 11 |
| **Own fine-tuned Hinglish Whisper** on Hugging Face | V3 |

### 2. Depth labels
Spike D: the prototype didn't separate EXPLAINED from MENTIONED reliably (two hand-labelled topics).

| Fix | Phase |
|---|---|
| Improved method (topic-segment boundaries, within-lecture score standing, no `?`/how/why cues), with the approved measurable fallback labels (SHOWN / MENTIONED / EXPLAINED rules) | 2 |
| Depth accuracy measured on the early labelled set; Krishna picks the method from the numbers | 3 |
| Depth accuracy on the full set, with a confusion matrix, published as measured | 17 |
| **Low label confidence → show the moment with no label**, never a wrong one. The moment still appears in All Moments and Play all; only the chip is left out. The confidence cut-off is set on the Phase 3 set and logged in DECISIONS; the unlabelled card state is designed with the moment card | 2 (confidence score), 3 (cut-off), 8 (UI) |

### 3. First-run download size
Everything at once is ~1.5 GB on a GPU laptop (Swift 281 + e5 235 + SigLIP 407 + Apex 577 MB, plus VAD and OCR), ~440 MB on CPU only.

| Fix | Phase |
|---|---|
| **Fast tier first:** Swift + Silero + e5 + OCR data (~525 MB on GPU, ~230 MB on CPU), so transcription and search start quickly | 3 (download manager order), 6 (download screen) |
| **SigLIP and the Accurate tier (Apex) download later, in the background.** Picture search turns on once SigLIP is in, for frames already kept. Whether a lecture that started on Fast is re-transcribed with Apex later stays **open for the Phase 3 plan**. Krishna's lean (2026-12-15): after the Phase 3 model comparison, prefer a one-tap **"Improve transcript"** option over a silent re-run, and **never overwrite Fix-a-word corrections** | 3, 6 |
| **Progress screen with size and time left** (from the measured download speed), per model and in total | 6 |
| **Resumable downloads:** finished files stay in the cache and are never fetched again; after a reload or a dropped connection, only unfinished files restart. Phase 3 checks whether a half-finished file can resume with HTTP Range requests from the Hugging Face CDN | 3 |
| **Search while processing** from the first minutes: windows are indexed as soon as they're transcribed | 3 (orchestrator), 7 (UI) |

### 4. Pre-launch real-user testing
All Phase 1 numbers come from one fast laptop (RTX 5060, 24 threads, fast network).

| Fix | Phase |
|---|---|
| Run the main flows (first visit + model download, add a video, process, search, Play all, reopen, Pack import) with Chrome DevTools **"Slow 4G"** network and **4–6× CPU throttling**, plus one **WASM-only (WebGPU off)** run. Record the timings (download time, time to first search result, processing RTF, search latency) in `docs/feedback-v1.md` next to the normal-laptop numbers | 18 (manual matrix) |

### 5. Hinglish accuracy
No Hinglish WER exists yet: Phase 1 measured WER only on English (long-algo) and judged Hinglish output by reading it, because there is no Hinglish reference transcript.

| Fix | Phase |
|---|---|
| Krishna corrects one Hinglish transcript (~20 min of video) by hand; the eval reports a **real Hinglish WER** for Fast and Accurate, used in the README. The reference stays in `evals/private/` | 17 |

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

## Phase 3 — `packages/ml` + early eval gate
**Depends on:** Phases 1–2.
**Goal:** registry, device tiers, self-hosted runtimes, download manager, the five workers, orchestrator with checkpoints/resume/device-lost fallback, `FakeMlProvider`, `/lab` end-to-end run. **Plus the early eval gate:** export test clips, ~15 labelled questions (`evals/questions-early.jsonl`), TypeScript runner, early `evals/baseline.json`, real `eval` / `eval:check`.
**First step (Krishna, 2026-12-14):** convert `Oriserve/Whisper-Hindi2Hinglish-Swift` (Apache-2.0, whisper-base fine-tune) to ONNX ourselves (Optimum export, fp32 + q8, same layout as onnx-community Whisper repos), check its output matches the community port `Hirecentive-D3l/Whisper-Hindi2Hinglish-Swift-ONNX` @ 5f3742e on the Phase 1 clips (same text, WER within 0.01 on long-algo 0–600 s), publish it under our own HF account, and pin that revision in the registry. The third-party port is never shipped.
**Default model check (Krishna, 2026-12-15):** before fixing which tier is the default on GPU laptops, compare **term recall** (share of spoken technical terms written correctly, after subject-word correction) next to WER for Apex and Swift on English technical lectures: the SQL clips, long-algo and MIT 9.04 (10–20 min). On the medical lecture Apex's term recall was much lower than Swift's (0.19 vs up to 0.63; "ratna" for retina) even though Apex has the better English WER. Add one English-science query (e.g. "retina") to the early eval set to see whether search still finds Apex's spelling. Krishna picks the default from both numbers.
**Moved from Phase 2 (Krishna, 2026-12-15):** both need the real e5 model and the one embed function, which live here, not in `packages/core`.
- **e5 prefix test:** a unit test fails if a window or query is embedded without its `passage: ` / `query: ` prefix.
- **Lecture Pack compatibility test:** windows embedded on the GPU (e5 fp16) searched with CPU query vectors (e5 q8), and the reverse, vs same-dtype runs. Hit@3 / MRR must stay within the eval gate's 3 points; if not, embed with one dtype everywhere. The GPU half needs Turbo + charger.
**Gate:** 10-min video end to end with live events; search mid-processing; cancel leaks nothing, resume works; no task > 200 ms; WASM path works; ML coverage ≥ 80%; `eval:check` passes against the early baseline.
**Risks → fallbacks:**
- Node can't run the same embedding model as the browser for evals → use Transformers.js in Node with the same registry entry; if a model only runs in the browser, export embeddings from `/lab` with the lecture data.
- Background-tab throttling stalls processing → keep work in workers, use Wake Lock, show a background-tab notice; checkpoint after every chunk so nothing is lost.
- WebGPU device lost mid-run → `E_WEBGPU_LOST` path continues on WASM from the last checkpoint.
- Krishna's labelling time → ~1 hour; runner and baseline can land as soon as the questions exist, within Phase 3's PR.

## Phase 4 — Storage + Lecture Packs
**Depends on:** Phases 2–3.
**Goal:** Dexie schema v1, repositories with batched writes, re-link flow, storage helpers, migration harness, Pack export/import in a worker with index rebuild.
**Gate:** repository/migration/Pack tests green; reload keeps lectures; re-link via handle and picker; Pack round trip gives identical results; every attack fixture rejected; Security Auditor findings fixed; eval gate green.
**Risks → fallbacks:**
- Quota errors mid-write → batched writes in transactions so a failure rolls back the batch; space check before processing; `E_STORAGE_QUOTA` message.
- File System Access missing outside Chrome/Edge → one-time picker with name/size/lastModified + fingerprint check.
- Untrusted Pack data → zod at every boundary, size limits, never deserialize the index (rebuild).

## Phase 5 — Design system, logo, app shell (Ponytail OFF)
**Depends on:** Phase 0 shadcn init only, but BUILD_PROMPT keeps it after Phase 4; every UI phase after it depends on it.
**Goal:** tokens, glass (incl. reduced-transparency, more-contrast and forced-colours fallbacks), motion tokens, fonts, theme without flash, restyled shadcn components, logo + `brand:export`, app shell, shared primitives, Playwright e2e + visual baselines in CI.
**Gate:** tokens only; contrast report passing; glass + fallbacks correct; logo in all variants; no white flash; shell screenshots approved by Krishna.
**Risks → fallbacks:**
- Glass cost on integrated GPUs and phones (research #15) → keep the ≤ 4 layers rule; **ask Krishna** about the 22 vs 16 px blur test and a "no glass inside glass" rule (deferred to this phase).
- Visual baselines differ between Windows and Linux → baselines only from Linux CI; add an "update snapshots" CI job.
- Safari ignores `prefers-reduced-transparency` → default glass must pass contrast by itself; in-app setting is the Safari path (DESIGN_SYSTEM §6.1).

## Phases 6–13 — Product screens (Ponytail OFF)
Each depends on Phase 5 plus the phases named; each gate includes Hallmark audit, light + dark screenshots at 1440/1280/390, e2e + visual tests, and the eval gate when search code changes.

| Phase | Builds | Depends on | Main risk → fallback |
|---|---|---|---|
| 6 Library + add-a-video | Library bento, drop zone, before-processing sheet, subject words, model download screen | 3, 4, 5 | Codec surprises (MKV, HEVC) → clear `E_CODEC_UNSUPPORTED` with a convert-to-MP4 guide |
| 7 Processing view | Stage list, live transcript, search while processing, skip-silence stat, notify/keep-awake, cancel/resume, error states | 6 | Notification/Wake Lock permission denied → work without them, no nagging |
| 8 Workspace (**the product**) | Layout, FileAdapter + player, timeline, transcript, finder bar, All Moments, the jump, Ctrl+F feel | 7 | Ranking/depth labels feel wrong on real lectures → tune against the early eval set; never ship a depth label the eval says is mostly wrong |
| 9 Play all + Topic Index | Play all controller + pill, Topic Index tab | 8 | Topic Index is junk on real lectures → Krishna judges a 1-hour lecture; tune stopwords/segmentation, hide the tab if still poor (ask first) |
| 10 Picture search, Slides PDF, Copy code | Picture channel in moments, Slides gallery + PDF, `CodeBlock` with Shiki | 8 | CLIP false positives → score calibration (research #13); OCR errors in code → "best-effort copy" label stays |
| 11 Revision sheet, exports, Fix a word | Sheet + print PDF, exports menu, Fix a word with re-embed | 8 | Devanagari print shaping → browser print only (Spike F result) |
| 12 YouTube mode | Link parsing, nocookie player, transcript paste, YouTubeAdapter | 8 | YouTube transcript copy format changes → parser fixtures + `.srt`/`.vtt` upload as a second path |
| 13 Packs UI + phone | Share/Open Pack, phone layouts, embedding-model consent | 4, 8, 12 | Large Packs over WhatsApp → size shown up front; thumbnails/slides optional |

## Phase 14 — Privacy, Report a problem, analytics, headers
**Depends on:** Phases 6–13 (all flows exist to test under CSP).
**Goal:** privacy page, Report dialog (sanitised), Vercel Analytics with opt-out, CSP + headers with build-time hashes, audits, "no content leaves" e2e.
**Gate:** zero CSP errors in every flow on a preview; audits clean; Report URL contains nothing private.
**COOP/COEP (approved by Krishna, 2026-12-15):** `COOP: same-origin` + `COEP: credentialless` on `/app/**` only (Phase 1's original plan), never on YouTube mode or the landing page (Phase 1: CPU transcription 5.1× faster when isolated). With the headers on, test on a preview that these still load: Hugging Face model downloads (`huggingface.co`, `*.hf.co`), the self-hosted ONNX Runtime and Tesseract files, and Vercel Analytics. `COEP: require-corp` is only the fallback, if `credentialless` causes a problem; test again after switching. Check `crossOriginIsolated === true` in Chrome; Firefox/Safari without `credentialless` run single-threaded, as today.
**Risks → fallbacks:** CSP breaks model downloads or the YouTube embed → exact hosts from Spike A; COOP/COEP off on YouTube mode (DECISIONS 2026-12-15); test every flow on the preview, not just locally.

## Phase 15 — Landing, the 4 effects, sample lecture (Ponytail OFF)
**Depends on:** Phases 5, 8 (real components in the live frame), 14 (headers).
**Goal:** hero, scroll-scrub demo, bento with script morph, privacy and proof sections (proof hidden), FAQ, SEO, `build:sample` pipeline.
**Gate:** 60 fps effects with reduced-motion fallbacks; Lighthouse Perf ≥ 90, A11y ≥ 95, BP ≥ 95, SEO ≥ 95; screenshots approved.
**Risks → fallbacks:** landing JS budget (≤ 170 KB) blown by GSAP/Lenis → load them only on `/`, lazy; sample video still undecided → "Try the sample" stays hidden, demo content labelled "Demo"; copy leads with All Moments, screen search and Hinglish, not privacy (research #8).

## Phase 16 — Tests + CI completion
**Depends on:** Phases 1–15.
**Goal:** every suite in TESTING §2–6, full visual matrix, axe, Lighthouse CI, `test:smoke`, CI = TESTING §11.
**Gate:** CI green; a deliberately broken test fails CI; smoke test passes locally.
**Risks → fallbacks:** flaky e2e from real timing → `FakeMlProvider`, fixed data and dates, `animations: 'disabled'`; quarantine and fix rather than retry-until-green.

## Phase 17 — Evals (full set)
**Depends on:** Phases 8–12 (all search channels), Krishna's labelling (~2 hours for ~70 questions).
**Goal:** extend the Phase 3 runner to the full set, `report.py`, ablation A–F, WER, speed per tier; replace the early baseline; un-hide the landing proof with real numbers.
**Hinglish WER (Krishna, 2026-12-15):** Krishna corrects one Hinglish transcript by hand (~20 min of video) as the reference; the report gives a real Hinglish WER for Fast and Accurate, and the README uses it. The reference stays in `evals/private/`.
**Gate:** `evals/reports/v1.0.md` complete, with the Hinglish WER; real numbers on the site, never rounded up.
**Risks → fallbacks:** sample lecture (L1) still undecided → run on L2–L4 first, as BUILD_PROMPT allows; numbers lower than hoped → publish them honestly and list fixes in `docs/v2-ideas.md`.

## Phase 18 — Polish, audits, real-world testing
**Depends on:** Phase 17.
**Goal:** Impeccable + SlopScan + Design Auditor, Vercel guidelines, keyboard and screen-reader pass, manual matrix (incl. forced Fast/WASM and a 3-hour lecture, plus the main flows under DevTools "Slow 4G" + 4–6× CPU throttling and one WASM-only run, timings recorded; Quality plan §4), 3–5 real users, GStack `/qa`, Reality Checker against every PRD acceptance criterion.
**Gate:** every PRD V1 feature verified one by one; audits clean; feedback collected and key fixes merged.
**Risks → fallbacks:** real users find a core flow confusing → fix before ship even if it costs a week; push nice-to-haves to `docs/v2-ideas.md`.

## Phase 19 — Ship V1
**Depends on:** Phase 18.
**Goal:** global §9 checklist, production deploy, `v1.0.0` tag + release, final README with diagram and eval numbers, launch drafts for Krishna, Dependabot.
**Gate:** production live at `usekinora.vercel.app`; tag + release exist; README final.
**Risks → fallbacks:** production breaks after merge → Vercel instant rollback first, then fix on a branch.

---

## Cross-phase risks to watch every phase
- **Context and scope creep:** one phase per branch; anything new goes to `docs/v2-ideas.md` unless Krishna approves it.
- **Dependency drift:** exact pins; Dependabot security updates only (Phase 19); Next/Transformers.js upgrades only between phases with a decision logged.
- **Vercel builds on Node 24, CI on Node 26:** if a build differs, reproduce on 24 locally before changing code.
- **Vitest flake (Phase 0):** solved in Phase 1 (lowercase drive letter → two Vitest instances; `npm test` goes through `scripts/vitest.mjs`). Always run tests with `npm test`, not bare `npx vitest`, on Windows.
