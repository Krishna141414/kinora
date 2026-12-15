# Phase 1 — Tech spikes: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** run spikes A–G in a dev-only `/lab` on Krishna's RTX 5060 and in WASM mode, record real numbers, and choose every model for both tiers.

**Architecture:** a dev-only Next.js route (`/lab`, `page.lab.tsx`, excluded from production builds) runs one spike per page load inside Web Workers and exposes progress and results on `window.__lab`. A Node driver (`scripts/lab/run.mjs`) starts Krishna's installed Chrome with Playwright, checks the GPU, feeds the clip, samples `nvidia-smi` and Chrome's memory, enforces a safety stop, and writes raw JSON to `evals/private/spikes/`. Claude summarises the numbers into `docs/spike-results.md`.

**Tech stack:** Next.js 16.5.1 · Transformers.js 4.3.2 (ORT-web 1.31.1) · Mediabunny 1.66.7 · Tesseract.js 7.0.0 · Orama 3.1.18 (+ data-persistence) · Dexie 4.4.7 · pdf-lib 1.17.1 · @ricky0123/vad-web 0.0.31 (only to compare) · @playwright/test 1.66.0 · Vitest 5.1.2.

**Spec:** BUILD_PROMPT.md §Phase 1 (what), `docs/plans/phase-1-design.md` (how, incl. Krishna's GPU rules), ARCHITECTURE §5–7, SECURITY §3–4, `docs/research.md` #1–5, #9, #12–13.

## Global Constraints
- Branch `feat/phase-1-spikes`; Ponytail **Full**; Conventional Commits; never commit to `main`.
- **Chrome:** `C:\Program Files (x86)\Google\Chrome\Application\chrome.exe`, headed, profile `%LOCALAPPDATA%\Temp\kinora-lab-chrome`. Never bundled Chromium, never the real profile.
- **GPU guard on every run:** adapter vendor/architecture/description + `shader-f16` go into the results; a non-NVIDIA adapter stops the run (exit code 3) and nothing is recorded.
- **Safety stop:** GPU `memory.used` > 7,600 MiB or Chrome private memory > 10,240 MB → close the browser, mark the run `aborted`, keep the samples.
- **Tell Krishna before any run over `long-algo.mp4` in full** (Task 5) and wait for his "go".
- Clips are read from `D:\kinora-test-clips\` only. Raw results go to `evals/private/spikes/`; committed docs hold numbers only.
- Installs: exact versions, from CLAUDE.md §7 only. `@pdf-lib/fontkit` needs Krishna's OK first (Task 8).
- `/lab` must not exist in `apps/web/out/` after `npm run build`.
- Context7 before each library's first use; HF MCP for every model id, revision, size and licence.
- Spike code is throwaway: unit tests only for helpers that move to `packages/core` / `packages/ml` later (listed per task).
- Models load only in `/lab` (never on `/`).

## Review Focus
1. **The Whisper GPU leak freezing the laptop mid-run:** the safety stop must fire before memory runs out. → Task 1 watchdog test + a dry run with a low limit.
2. **The GPU guard passing on a blank or Intel adapter** (Chrome can return empty `adapter.info` strings): blank must count as "not NVIDIA". → Task 1 `isNvidiaAdapter` tests.
3. **A file with an undecodable extra track** (`long-algo.mp4` has an `mp4v` track): decoding must pick the first decodable track. → Task 3 lab assertion on `long-algo.mp4`.
4. **Words duplicated or lost at 30-second chunk seams**, and text invented in silence (research #2): → Task 3 `dedupeSeam` test; Task 3 silence-only transcription check.
5. **The laptop sleeping or throttling the tab while unattended:** gaps in samples must be detected, not silently averaged. → Task 1 sampler flags gaps > 10 s; Task 5 checks the flag is false before numbers are recorded.

---

### Task 1: Lab harness, GPU guard, safety stop

**Files:**
- Modify: `apps/web/next.config.ts` (dev-only `pageExtensions`; dev-only COOP/COEP headers when `LAB_ISOLATED=1`)
- Create: `apps/web/app/lab/page.lab.tsx` (client page: file input `data-lab="clip"`, spike switch from `?spike=`, Screen Wake Lock while running)
- Create: `apps/web/app/lab/bridge.ts`, `apps/web/app/lab/gpu.ts`
- Create: `scripts/lab/run.mjs` (CLI), `scripts/lab/monitor.mjs` (pure helpers), `scripts/lab/monitor.test.mjs`
- Modify: root `package.json` (`"lab": "node scripts/lab/run.mjs"`, devDependency `@playwright/test@1.66.0`)

**Interfaces:**
- Produces (page side, `bridge.ts`):
  - `type LabState = { status: 'idle'|'running'|'done'|'error'; adapter?: AdapterReport; events: LabEvent[]; result?: unknown; error?: string }` on `window.__lab`
  - `window.__labStart(params: Record<string, unknown>): void` (spike reads `params`)
  - `labEvent(type: string, data: Record<string, unknown>): void` (timestamped with `performance.now()`), `labDone(result: unknown)`, `labFail(err: unknown)`
- Produces (`gpu.ts`): `getAdapterReport(): Promise<AdapterReport>`, where `AdapterReport = { vendor: string; architecture: string; device: string; description: string; isFallbackAdapter: boolean; shaderF16: boolean; maxBufferSize: number; maxStorageBufferBindingSize: number; deviceMemory: number | null; hardwareConcurrency: number }`, requested with `powerPreference: 'high-performance'`; `null` if no WebGPU.
- Produces (`monitor.mjs`): `isNvidiaAdapter(a: AdapterReport | null): boolean`, `parseNvidiaSmiLine(line: string): { t: number; usedMiB: number; util: number }`, `overLimit(sample: { usedMiB?: number; privateMB?: number }, limits = { gpuMiB: 7600, privateMB: 10240 }): string | null` (the reason or null), `findGaps(times: number[], maxGapMs = 10000): number[]`.
- Produces (CLI): `npm run lab -- --spike <id> --clip "<file name>" [--params <json file>] [--fresh-profile] [--isolated] [--gpu-limit-mib <n>]` → writes `evals/private/spikes/<spike>-<clip>-<iso>.json` with `{ spike, clip, params, adapter, gpuBaselineMiB, gpuSamples, memSamples, gaps, hosts, events, result, error, aborted }`.

- [ ] **Step 1: Context7 checks:** Next.js `pageExtensions` (App Router) and `headers()` under `output: 'export'` in dev; Playwright `launchPersistentContext` `executablePath`, `setInputFiles` with 350 MB local files, `context.on('request')`.
- [ ] **Step 2: Write failing tests** in `scripts/lab/monitor.test.mjs`:
  - `isNvidiaAdapter({vendor:'nvidia', …})` → true; `{vendor:'intel'}` → false; `{vendor:'', description:''}` → false; `{vendor:'', description:'NVIDIA GeForce RTX 5060 Laptop GPU'}` → true; `null` → false.
  - `parseNvidiaSmiLine('2026/12/13 16:20:01.123, 4120, 87')` → `{ usedMiB: 4120, util: 87 }` (plus a parsed `t`).
  - `overLimit({usedMiB:7601})` → string containing `GPU`; `{privateMB:10241}` → string containing `RAM`; `{usedMiB:7600, privateMB:10240}` → null.
  - `findGaps([0, 1000, 12500, 13500])` → `[1]`.
- [ ] **Step 3:** `npm test -- --project scripts` → the 4 new tests FAIL (module missing).
- [ ] **Step 4: Implement `monitor.mjs`**; run again → PASS.
- [ ] **Step 5: Implement the page, bridge, gpu and the driver.** The driver: start `next dev` if `http://localhost:3000/lab` doesn't answer; launch Chrome; open `/lab?spike=<id>`; wait for `__lab.adapter` (the page also shows the ARCHITECTURE §6.2 integrated-GPU tip when the adapter looks integrated, and logs `tipShown`); **abort with exit 3 unless `isNvidiaAdapter`**; baseline `nvidia-smi --query-gpu=timestamp,memory.used,utilization.gpu --format=csv,noheader -lms 1000`; sample Chrome private memory every 5 s (`Get-CimInstance Win32_Process` filtered on the profile path in `CommandLine`); `setInputFiles`; `__labStart(params)`; poll until `done`/`error` or `overLimit` → close the browser; write the JSON.
- [ ] **Step 6: Verify the guard on real hardware:** `npm run lab -- --spike gpu` (a spike that only reports the adapter). Expected: JSON with `vendor` matching `/nvidia/i`, `shaderF16: true`, exit 0. If it isn't NVIDIA: stop and tell Krishna.
- [ ] **Step 7: Verify the safety stop:** `npm run lab -- --spike gpu-burn --gpu-limit-mib <baseline + 300>` (a spike that allocates WebGPU buffers in 100 MiB steps). Expected: `aborted: "GPU …"`, browser closed, exit 4.
- [ ] **Step 8: Verify the production build:** `npm run build` then `Test-Path apps/web/out/lab` → `False`; `npm run lint`, `npm run typecheck`, `npm test` green.
- [ ] **Step 9: Commit** `feat(lab): dev-only /lab harness with GPU guard and safety stop`.

### Task 2: Spike A — transcription

**Files:**
- Create: `apps/web/app/lab/audio/resample.ts` (+ `resample.test.ts`), `apps/web/app/lab/audio/decode.ts`
- Create: `apps/web/app/lab/metrics/wer.ts` (+ test), `apps/web/app/lab/metrics/srt.ts` (+ test)
- Create: `apps/web/app/lab/spikes/asr.worker.ts`, `apps/web/app/lab/spikes/asr.ts`, `scripts/lab/matrices/A.json`
- Modify: `apps/web/package.json` (`@huggingface/transformers@4.3.2`; move `mediabunny@1.66.7` from `packages/ml` to `apps/web`, since the lab is its only user until Phase 3)

**Interfaces:**
- Produces: `downmix(channels: Float32Array[]): Float32Array`; `resample(x: Float32Array, fromHz: number, toHz: number): Float32Array` (48 k→16 k: low-pass FIR then keep every 3rd sample; other ratios: linear interpolation; use Mediabunny's own resampling instead if Context7 shows it has one).
- Produces: `decodeToMono16k(file: File, range?: { fromSec: number; toSec: number }): Promise<Float32Array>`.
- Produces: `normalizeForWer(text: string): string[]`, `wordErrorRate(ref: string, hyp: string): number`; `parseSrt(text: string): { start: number; end: number; text: string }[]`, `textBetween(cues, fromSec, toSec): string`.
- Worker message in: `{ modelId, revision, device: 'webgpu'|'wasm', dtype: string | Record<string,string>, language: 'en'|'hi'|null, timestamps: true|'word', audio: Float32Array }`. Out: `labEvent('load', {file, loaded, total, ms})`, then `{ text, chunks: {timestamp:[number,number|null], text:string}[], loadMs, inferMs }`.

- [ ] **Step 1: Context7** (Transformers.js 4.3.2: ASR pipeline options `chunk_length_s`, `stride_length_s`, `return_timestamps`, `language`, `task`, per-module `dtype`, `progress_callback`, `ModelRegistry.get_pipeline_files`; Mediabunny `AudioSampleSink`). **HF MCP**: pin a `revision` commit for each candidate and note sizes per dtype and licences.
- [ ] **Step 2: Failing tests:**
  - `resample`: 1 s of a 1 kHz sine at 48 kHz → length 16000 ± 1, RMS within 2% of the input's; a 12 kHz sine at 48 kHz → RMS < 0.05 after resampling (aliasing removed).
  - `wordErrorRate('the cat sat', 'the cat sat')` → 0; `('the cat sat', 'the bat sat')` → 1/3; `('a b c d', 'a c d')` → 0.25; punctuation and case ignored (`'Hello, World.'` vs `'hello world'` → 0).
  - `parseSrt` on the 3-cue fixture copied in the test (cues 1–3 format of `long-algo.srt`, text made up) → 3 cues with `start` 0, 0.05, 1.77; multi-line text joined with a space; `textBetween(cues, 0, 2)` returns the cues overlapping 0–2 s.
- [ ] **Step 3:** `npm test -- --project web` → FAIL; implement; → PASS.
- [ ] **Step 4: Matrix `A.json`** (each row = one page load):
  - Models: `onnx-community/whisper-base`, `-small`, `-large-v3-turbo`, `onnx-community/Whisper-Hindi2Hinglish-Apex-ONNX`, `onnx-community/zero-stt-hinglish-ONNX`, plus the community Hindi2Hinglish-Swift port if it loads.
  - WebGPU: encoder `fp32` vs `fp16`, decoder `q4`, for every model.
  - WASM: `q8`, for base and small only.
  - Clips: `GROUP BY.mp4`, `GROUP BY HINGLISH.mp4` (with `language` null vs `'hi'` vs `'en'`), and `long-algo.mp4` 0–600 s (English WER vs `long-algo.srt` over the same range).
- [ ] **Step 5: Cold download:** run each model once with `--fresh-profile` for download bytes and time; record every request host (for the CSP).
- [ ] **Step 6: Warm runs** of the whole matrix. Record per row: load ms, infer ms, RTF, whole-path ms (decode + load + infer), GPU-memory delta peak, WER (long-algo), Urdu-script character count (U+0600–U+06FF), Devanagari vs Latin share.
- [ ] **Step 7: COOP/COEP question:** whisper-base WASM on the 600 s slice, normal vs `--isolated` (multi-threaded). Record the speed-up.
- [ ] **Step 8: Commit** `feat(lab): spike A ASR candidates on WebGPU and WASM` (code + matrix only, no results).

### Task 3: Spike B — streaming decode, VAD, codecs, fallbacks

**Files:**
- Create: `apps/web/app/lab/audio/stream.ts`, `apps/web/app/lab/audio/seam.ts` (+ `seam.test.ts`), `apps/web/app/lab/spikes/long.worker.ts`, `apps/web/app/lab/spikes/vad.ts`, `apps/web/app/lab/spikes/codecs.ts`, `scripts/lab/matrices/B.json`
- Modify: `apps/web/package.json` (`@ricky0123/vad-web@0.0.31`, removed again if Silero via ORT wins), `package-lock.json` (this commit also carries the Mediabunny move)

**Interfaces:**
- Produces: `pickDecodableTracks(input: Input): Promise<{ audio: InputAudioTrack | null; video: InputVideoTrack | null }>` (first track with `canDecode()`); `streamMono16k(file: File, chunkSec = 30): AsyncGenerator<{ startSec: number; samples: Float32Array }>` (bounded memory: holds one chunk).
- Produces: `speechRegions(samples16k: Float32Array, opts = { mergeGapSec: 0.6, padSec: 0.2, minSec: 0.3 }): { start: number; end: number }[]` (both VAD candidates return this shape).
- Produces: `dedupeSeam(prev: Word[], next: Word[]): Word[]` where `Word = { text: string; start: number; end: number }`: drops words in `next` that start before `prev`'s last end and match a word in `prev` by text.

- [ ] **Step 1: Context7:** Mediabunny streaming (`AudioSampleSink.samples()`, `canDecode`), Transformers.js/ORT for Silero (`onnx-community/silero-vad` via `InferenceSession` from the ORT that Transformers.js bundles), vad-web `NonRealTimeVAD`.
- [ ] **Step 2: Failing test** `dedupeSeam`: prev ends `…[group 29.1–29.4][by 29.4–29.8]`, next starts `[group 29.2–29.5][by 29.5–29.9][clause 30.0–30.4]` → next becomes `[clause]`; with no overlap in time, nothing is dropped. FAIL → implement → PASS.
- [ ] **Step 3: Track check** (Review Focus 3): lab assertion that `pickDecodableTracks` on `long-algo.mp4` returns the avc1 video track and the AAC audio track, and logs the skipped `mp4v` track.
- [ ] **Step 4: VAD comparison** on `long-algo.mp4` 0–600 s and `GROUP BY HINGLISH.mp4`: regions, speech share, ms per minute of audio, model size, one ORT or two. Then transcribe **only the silence regions** with the Task 2 front-runner: invented text there = a hallucination count. Pick one VAD; uninstall vad-web if it loses.
- [ ] **Step 5: Codecs:** `codecs.ts` reports `VideoDecoder/AudioDecoder.isConfigSupported` for the 5 clips' codecs plus `hvc1`, `vp09`, `av01`, `opus`, and Mediabunny `canDecode`, in Chrome, Edge (`channel: 'msedge'`) and Playwright Firefox (`npx playwright install firefox`). No GPU numbers recorded there.
- [ ] **Step 6: Fallbacks** on `long-algo.mp4`: `decodeAudioData` on 0–20 min vs the whole file (time, peak private memory → confirms the < 20 min rule); `<video>` seek + canvas, ms per frame for 50 frames.
- [ ] **Step 7: Dry run of the long pipeline on 0–600 s** (decode → VAD → ASR per region with timestamps → `dedupeSeam`), with GPU memory logged per chunk. This is the rehearsal for Task 5; leak growth per chunk is visible already here.
- [ ] **Step 8: Commit** `feat(lab): spike B streaming decode, VAD and codec checks` (includes the Mediabunny move).

### Task 4: Spike C — frames, change detection, OCR, CLIP

**Files:**
- Create: `apps/web/app/lab/vision/dhash.ts` (+ test), `apps/web/app/lab/vision/tag.ts` (+ test), `apps/web/app/lab/spikes/vision.worker.ts`, `scripts/lab/matrices/C.json`
- Modify: `apps/web/package.json` (`tesseract.js@7.0.0`)

**Interfaces:**
- Produces: `toGray64x36(img: ImageData): Uint8Array`, `dHash64(gray: Uint8Array): bigint`, `hamming(a: bigint, b: bigint): number`, `meanAbsDiff(a: Uint8Array, b: Uint8Array): number`.
- Produces: `tagFrame(ocrText: string): 'code' | 'slide' | 'picture'` (code signals per ARCHITECTURE §5.5).
- Produces: per kept frame `{ t: number; dhash: string; ocr: { text: string; lines: {text,x,y,w,h,conf}[] }; tag; clip?: number[] }`, plus a 160 px JPEG thumbnail written by the driver to `evals/private/spikes/frames/<clip>/` so Claude can look at the frames.

- [ ] **Step 1: Context7** (Tesseract.js 7 worker API + `workerPath`/`corePath`/`langPath`; Transformers.js CLIP image and text feature extraction). **HF MCP:** CLIP candidates `Xenova/clip-vit-base-patch32` (MIT), `plhery/mobileclip2-onnx` (apple-amlr, licence flag), search for one more small CLIP port and for a multilingual CLIP text encoder with ONNX weights.
- [ ] **Step 2: Failing tests:** `dHash64` of a flat image → `0n`; a horizontal gradient vs its mirror → `hamming` 64; `meanAbsDiff` of identical arrays → 0. `tagFrame('SELECT dept, COUNT(*) FROM emp GROUP BY dept;')` → `code`; `('def fact(n):\n    return n * fact(n-1)')` → `code`; `('Recursion\nBase case and recursive case')` → `slide`; `('')` → `picture`. FAIL → implement → PASS.
- [ ] **Step 3: Sampling + change detection** on all 5 clips at 2 s and 3 s: frames kept per hour at hamming thresholds 4/6/8/10 and MAD thresholds; Claude looks at the kept thumbnails and picks the threshold that keeps every slide/code change without near-duplicates.
- [ ] **Step 4: OCR:** time per frame and readable-line share on a CODECLIP frame, a Recursion slide and a `long-algo` chalkboard frame (480×270, expected poor); `eng` vs `eng+hin` on one frame. Tesseract's default language-data host is allowed for the lab only and recorded (self-hosting is Phase 3).
- [ ] **Step 5: Tagging accuracy** on the kept frames vs Claude's labels from the thumbnails.
- [ ] **Step 6: CLIP:** embed kept frames with each candidate (WebGPU fp16 / fp32, WASM q8 for the small one): ms per frame, model size. Queries picked from what the frames really show (e.g. "code editor", "flowchart", "tree diagram", "graph", "slide with a title", "chalkboard"); precision@5 vs Claude's labels; raw cosine vs per-lecture z-score vs a whenframe-style bank of unrelated descriptions (research #13).
- [ ] **Step 7: Commit** `feat(lab): spike C frames, change detection, OCR and CLIP`.

### Task 5: The long-run session (`long-algo.mp4`, 53:21)

**Files:** `scripts/lab/matrices/long.json` only.

- [ ] **Step 1: Message Krishna and wait for "go":** plug in the charger, switch from ASUS "Silent" to the best performance mode, close heavy apps, leave the laptop alone for about <estimate from Task 3 Step 7, ×1.5> minutes.
- [ ] **Step 2: Run 1, ASR leak check:** Task 2's Accurate front-runner, WebGPU, `timestamps: true`, VAD on, **no mitigation**, safety stop armed. Record GPU memory per chunk; where (or whether) it stops.
- [ ] **Step 3: Run 2, mitigation** (only if Run 1 grew): `pipe.dispose()` and recreate every N chunks (N from Run 1's growth so the peak stays < 2 GB above baseline). Same metrics. If neither is flat, also try the Fast-tier model before deciding (plan risk: "worst case, Accurate tier uses a smaller model").
- [ ] **Step 4: Run 3, vision:** frames + change detection + OCR + CLIP over the full file with the Task 4 settings: frames kept per hour, OCR and CLIP time, memory.
- [ ] **Step 5: Validity check:** every run's `gaps` is empty and `adapter` is NVIDIA; otherwise discard that run and say so. Full-file WER vs `long-algo.srt`. Save segments, frames and CLIP vectors under `evals/private/spikes/long/` for Tasks 6 and 9.
- [ ] **Step 6: Tell Krishna it's finished,** with a 3-line summary.

### Task 6: Spike D — Hinglish search, spans and depth labels

**Files:**
- Create: `apps/web/app/lab/search/phonetic.ts` (+ test), `apps/web/app/lab/search/windows.ts` (+ test), `apps/web/app/lab/search/moments.ts`, `apps/web/app/lab/spikes/search.ts`, `evals/private/spikes/queries-d.json` (labels, private because they quote the clips)
- Modify: `apps/web/package.json` (`@orama/orama@3.1.18`)

**Interfaces:**
- Produces: `toPhoneticKey(text: string): string` (ARCHITECTURE §7.0 rules, one key per token, space-joined).
- Produces: `buildWindows(segments: { start: number; end: number; text: string }[], sizeSec = 25, overlap = 0.5): { start: number; end: number; text: string; segmentIdx: number[] }[]`.
- Produces: `findMoments(scored: { start: number; end: number; score: number; text: string }[], opts): Moment[]` with `Moment = { start, end, jumpAt, depth: 'EXPLAINED'|'EXAMPLE'|'SHOWN'|'MENTIONED', features: Record<string, number> }` (prototype of ARCHITECTURE §7.3–7.4).

- [ ] **Step 1: Context7** (Orama 3 hybrid search: `insert`, `search({ mode: 'hybrid', vector, … })`, typo tolerance). **HF MCP:** confirm embedding candidates `Xenova/paraphrase-multilingual-MiniLM-L12-v2` and `Xenova/multilingual-e5-small` (dims, sizes, licences of the base models; e5 needs `query: ` / `passage: ` prefixes), search for one small multilingual cross-encoder reranker with ONNX weights.
- [ ] **Step 2: Failing tests:** `toPhoneticKey` gives the same key for these pairs: `paise kaise bachaye` / `पैसे कैसे बचाएं`, `bahut` / `बहुत`, `zaroori` / `jaruri` / `ज़रूरी`, `samajh` / `समझ`, `recursion ka base case` / `रिकर्शन का बेस केस`, plus 10 more pairs taken from the Hinglish clip's real Devanagari output. `buildWindows` on 4 segments of 10 s → windows start 0, 12.5, 25 (approx), each lists its segment indexes. FAIL → implement → PASS (Phase 2 grows the pairs to ≥ 40).
- [ ] **Step 3: Queries:** Claude drafts 15 queries with relevant time ranges over GROUP BY (EN), GROUP BY HINGLISH (Devanagari + Roman output), Recursion and long-algo: 5 English, 5 Roman Hinglish (incl. spelling variants), 2 Devanagari, 3 vague/half-English. Saved privately; listed in `spike-results.md` for Krishna's review by query text and target time only.
- [ ] **Step 4: Compare** keyword / vector / hybrid / hybrid+phonetic × the two embedding models: Hit@3, Recall@10, MRR, query latency (keyword stage and full). Embedding ms per window on WebGPU and WASM.
- [ ] **Step 5: Spans + depth** on GROUP BY and one long-algo topic: Claude labels each real moment EXPLAINED / EXAMPLE / MENTIONED from the transcript; check that the prototype's "best explanation first" order puts EXPLAINED above MENTIONED; record the feature values that separate them (these seed `weights.ts` in Phase 2). If they don't separate: stop and discuss with Krishna (plan risk).
- [ ] **Step 6: Reranker** (only if a small ONNX one exists): Hit@3 with and without it, latency.
- [ ] **Step 7: Commit** `feat(lab): spike D phonetic key, hybrid search and moment prototype`.

### Task 7: Spike E — subject words

**Files:** Create `apps/web/app/lab/spikes/subject.ts`.

**Interfaces:** Consumes `toPhoneticKey` (Task 6). Produces `postCorrect(words: string[], terms: string[]): { words: string[]; changes: { i: number; from: string; to: string }[] }` (replace when phonetic keys are within edit distance ≤ 1 and the term has ≥ 4 letters; original kept in `changes` for undo).

- [ ] **Step 1: Check the source:** grep the installed `@huggingface/transformers` for `prompt_ids` / prompt handling in Whisper generation and confirm with Context7. Record yes/no.
- [ ] **Step 2: Failing test** `postCorrect(['grup','bai','clause'], ['GROUP BY','HAVING'])` → `words` `['GROUP BY','clause']` with one change `{ i: 0, from: 'grup bai', to: 'GROUP BY' }`; `postCorrect(['having'], ['HAVING'])` → no change (already correct); a 3-letter term is never applied. FAIL → implement → PASS.
- [ ] **Step 3: Test on both GROUP BY clips** with SQL terms (`GROUP BY, HAVING, COUNT, SUM, AVG, aggregate, SELECT, WHERE`): term recall without help / with prompting (if supported) / with post-correction; any wrong replacements. Medical terms: not tested (no clip, see the design doc).
- [ ] **Step 4: Pick the method**; commit `feat(lab): spike E subject words`.

### Task 8: Spike F — PDFs

**Files:** Create `apps/web/app/lab/spikes/pdf.ts`, `apps/web/app/lab/print-test.lab.tsx` (a print page with Devanagari, Roman Hinglish and code); modify `apps/web/package.json` (`pdf-lib@1.17.1`).

- [ ] **Step 1:** Context7 (pdf-lib `embedJpg`, `addPage`, `save`). **Ask Krishna about `@pdf-lib/fontkit`** (needed to try Devanagari in pdf-lib; dev-only, lab-only).
- [ ] **Step 2: Slides PDF** from 20 kept Recursion/CODECLIP frames: size, ms, opens in Chrome's viewer.
- [ ] **Step 3: Print test:** the installed Chrome exe in headless mode → `page.pdf()` of the print page → Claude reads the PDF and checks Devanagari shaping (`कि`, `र्श`, `ज़`, conjuncts) and Hinglish line breaks.
- [ ] **Step 4:** pdf-lib + fontkit + Noto Sans Devanagari (OFL) on the same text if Krishna OK'd fontkit; otherwise cite pdf-lib's missing complex-script shaping. Commit `feat(lab): spike F slides PDF and Devanagari print check`.

### Task 9: Spike G — storage size

**Files:** Create `apps/web/app/lab/spikes/storage.ts`; modify `apps/web/package.json` (`dexie@4.4.7`, `@orama/plugin-data-persistence@3.1.18`).

- [ ] **Step 1:** Context7 (Dexie 4 tables + `bulkPut`; Orama persistence `persist`/`restore`; `navigator.storage.estimate`).
- [ ] **Step 2: Store** the Task 5 lecture in a lab-only Dexie DB, shaped like DATABASE.md: segments, windows + embeddings (Float32 and Int8), frames + OCR, CLIP vectors, 160 px thumbnails, Orama snapshot. Size per part (from `estimate()` deltas), write time.
- [ ] **Step 3: Reopen:** reload the page, open the DB, restore Orama, run one query: ms to first result. Delete the lab DB afterwards.
- [ ] **Step 4:** Commit `feat(lab): spike G storage size and reopen time`.

### Task 10: Results, model choices, records, PR

**Files:** Create `docs/spike-results.md`; modify `docs/DECISIONS.md`, `docs/PROGRESS.md`, `CHANGELOG.md`, `docs/ARCHITECTURE.md` §6.1 table (only if a choice differs from the candidates), `docs/SECURITY.md` §3.1 (exact HF hosts).

- [ ] **Step 1: `spike-results.md`:** one table per spike (numbers, chosen option, reason), the GPU adapter line on top, the 15 queries + picture queries for Krishna's review, and the **model registry table** for Fast and Accurate: `{ id, task, hfId, revision, dtype, device, sizeMB, tier, licence }` for ASR, VAD, embeddings, CLIP, OCR.
- [ ] **Step 2: DECISIONS:** VAD choice, subject-words method, COOP/COEP, CSP hosts, reranker yes/no, Transformers.js pin + leak mitigation, every model + licence.
- [ ] **Step 3: Privacy check:** `git grep -n -i -E "<5 distinctive phrases from each clip's transcript>"` on the branch → no hits; `node scripts/check-secrets.mjs --all` → clean.
- [ ] **Step 4:** `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` (+ `Test-Path apps/web/out/lab` → False).
- [ ] **Step 5: GStack `/review`** on the branch diff; fix findings.
- [ ] **Step 6: PR** `feat(lab): spikes for ASR, VAD, OCR, CLIP, Hinglish search, moments, PDFs` → CI green → Vercel preview checked (`/lab` returns 404) → **Krishna reviews `spike-results.md`** → squash-merge.
- [ ] **Step 7: End-of-phase message** (BUILD_PROMPT Appendix A) and wait for "next".
