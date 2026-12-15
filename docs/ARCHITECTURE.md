# ARCHITECTURE — Kinora

> **Skills for this file**
> - **Superpowers** `/superpowers:write-plan` — turn each section into a phase plan before coding it.
> - **transformers-js skill** + **Hugging Face MCP** — model choice, loading, WebGPU/WASM, ONNX availability, licences.
> - **Context7** — current APIs for Next.js, Transformers.js, Mediabunny, Tesseract.js, Orama, Dexie, Comlink, YouTube IFrame API, pdf-lib, fflate.
> - **Addy Osmani agent skills** — performance budgets, workers, memory.
> - **Matt Pocock skills** — types, discriminated unions, zod at boundaries.
> - **Diagram Design** — turn §1 into the README architecture diagram (Phase 19).
>
> Anything marked **(verify)** must be confirmed with Context7 / Hugging Face MCP / a spike before relying on it. Record the result in `docs/DECISIONS.md`.

---

## 1. Big picture

```
                    ┌──────────────────────── Browser (everything happens here) ────────────────────────┐
  Video/audio file ─┤ media.worker ─► audio stream ─► VAD ─► asr.worker (Whisper) ─► speech segments ─┐ │
                    │              └► frames every 2–3 s ─► change detect ─► vision.worker            │ │
                    │                                            ├─ OCR (Tesseract) ─► screen segments ┤ │
                    │                                            └─ CLIP image embeddings ─► frames ───┤ │
  YouTube link +    │                                                                                   │ │
  pasted transcript ┤ packages/core parsers ─► speech segments ────────────────────────────────────────┤ │
                    │                                                                                   ▼ │
                    │  segments ─► phonetic key ─► windows (20–30 s, 50% overlap) ─► embed.worker ─► vectors │
                    │          ─► topic segmentation ─► Topic Index                                        │
                    │  index.worker: Orama hybrid index (inserted live = search while processing)          │
                    │  Dexie / IndexedDB: lectures, segments, windows, frames, topics, index, checkpoints  │
                    │                                                                                      │
  Search (Ctrl+K) ──┤  query ─► normalize + phonetic + abbreviations + embedding (+ CLIP text)            │
                    │        ─► hybrid scores per window + picture scores per frame                        │
                    │        ─► spans (moments) ─► depth labels ─► All Moments list                        │
                    │        ─► PlayerAdapter.seek ─► transcript glow / Play all                           │
                    └──────────────────────────────────────────────────────────────────────────────────────┘
  Network: only the static site (Vercel), model weights (Hugging Face), the YouTube player, page-view analytics.
```

---

## 2. Repo layout (npm workspaces)

```
kinora/
├─ apps/
│  ├─ web/                          # Next.js app, static export
│  │  ├─ app/
│  │  │  ├─ (marketing)/            # "/" landing, "/privacy"
│  │  │  ├─ app/                    # "/app" library, "/app/lecture", "/app/youtube", "/app/pack"
│  │  │  ├─ lab/                    # "/lab" dev-only spikes (excluded from production)
│  │  │  ├─ layout.tsx  not-found.tsx  globals.css
│  │  ├─ components/
│  │  │  ├─ ui/                     # shadcn components (generated)
│  │  │  ├─ kinora/                 # product components (player, finder, moments, transcript, topics, slides…)
│  │  │  ├─ brand/                  # KinoraLogo, KinoraMark (the ONLY place the logo is drawn)
│  │  │  └─ marketing/              # landing sections + effects
│  │  ├─ lib/
│  │  │  ├─ db/                     # Dexie schema, repositories, migrations
│  │  │  ├─ player/                 # PlayerAdapter: file + YouTube, Play all controller
│  │  │  ├─ stores/                 # zustand stores
│  │  │  ├─ pipeline/               # orchestrator client (talks to packages/ml workers)
│  │  │  ├─ report/                 # Report-a-problem builder
│  │  │  ├─ device/                 # capability + phone detection
│  │  │  └─ copy.ts                 # every user-facing string in one place
│  │  ├─ styles/                    # tokens.css, glass.css, motion.ts (design tokens)
│  │  ├─ public/
│  │  │  ├─ brand/                  # logo SVGs, favicons, OG image
│  │  │  ├─ ort/                    # self-hosted onnxruntime-web wasm files
│  │  │  ├─ tesseract/              # self-hosted tesseract worker, core wasm, traineddata
│  │  │  ├─ vad/                    # self-hosted VAD model + worklet (if vad-web is used)
│  │  │  └─ samples/                # precomputed sample lecture data (when decided)
│  │  ├─ e2e/                       # Playwright tests + screenshot baselines
│  │  └─ next.config.ts  vercel.json
│  └─ extension/                    # V2 only — keep the folder with a README placeholder in V1
├─ packages/
│  ├─ core/                         # pure TypeScript, no DOM/React; runs in browser AND Node
│  │  └─ src/ types/ parse/ text/ phonetic/ segment/ topics/ search/ moments/ vocab/ export/ pack/
│  └─ ml/                           # workers, model registry, device tiers, pipelines
│     └─ src/ registry/ device/ download/ media/ vad/ asr/ vision/ embed/ index/ orchestrator/ fake/
├─ evals/                           # questions, runner (TS), report (Python), baseline, reports
│  └─ private/                      # gitignored: third-party lecture exports
├─ scripts/                         # copy-runtime.ts (self-host ORT/Tesseract/VAD), brand-export.ts, build-sample.ts, csp-hashes.ts
├─ docs/                            # the 7 docs + PROGRESS.md, DECISIONS.md, research.md, plans/
├─ .github/                         # workflows/ci.yml, ISSUE_TEMPLATE/bug_report.yml, PR template
├─ CLAUDE.md  BUILD_PROMPT.md  README.md  CHANGELOG.md  LICENSE (MIT)
└─ package.json (workspaces)  tsconfig.base.json  .editorconfig  .gitignore  .nvmrc
```

**Import boundaries (enforced by ESLint):** `packages/core` imports nothing from `ml` or `web`. `packages/ml` may import `core`. `apps/web` imports both. Components never import Dexie directly — only through `lib/db` repositories.

---

## 3. Stack

| Layer | Choice | Notes |
|---|---|---|
| App | **Next.js (App Router), `output: 'export'`**, TypeScript strict | Fully static; `images.unoptimized: true`; no server features |
| Styling | **Tailwind CSS** + CSS variables (tokens) | Tokens in `apps/web/styles/tokens.css` |
| Components | **shadcn/ui** (Radix) + `lucide-react` icons | Through the shadcn MCP |
| Motion | **Motion** (`motion/react`) in the app; **GSAP + ScrollTrigger + Lenis** on the landing page | Motion tokens in `styles/motion.ts` |
| State | **zustand** | Small stores, §9 |
| Storage | **Dexie** (IndexedDB) | `docs/DATABASE.md` |
| Search | **Orama** hybrid (full-text + vector) + `@orama/plugin-data-persistence` | Runs in `index.worker` |
| ML runtime | **Transformers.js** (`@huggingface/transformers`) — WebGPU, WASM fallback | Self-hosted ORT wasm in `/public/ort/` |
| Media | **Mediabunny** + WebCodecs | Fallbacks in §5.1 |
| OCR | **Tesseract.js** (eng, + hin if the spike shows value) | Self-hosted in `/public/tesseract/` |
| VAD | Silero VAD — via Transformers.js **or** `@ricky0123/vad-web` (Spike B decides; prefer one ONNX runtime) | |
| Workers | Web Workers + **Comlink** | Transferables for audio/frames |
| Lists | `@tanstack/react-virtual` | Transcript, moments, gallery |
| PDF | **pdf-lib** for Slides PDF (images only); **browser print** for the Revision sheet | pdf-lib doesn't shape Devanagari (verify in Spike F) |
| Code highlight | **Shiki** (fine-grained bundle, few languages) | Copy code |
| Zip | **fflate** | Lecture Packs |
| Validation | **zod** | Every boundary: Packs, transcripts, settings, URLs |
| Numbers | `@number-flow/react` | "3 of 7" counter |
| Analytics | `@vercel/analytics` | Page views only |
| Tests | Vitest, Testing Library, fake-indexeddb, Playwright, axe | `docs/TESTING.md` |
| Hosting | Vercel (Hobby), root directory `apps/web` | |

---

## 4. Routes (static export → query params, never dynamic segments)

| Route | What |
|---|---|
| `/` | Landing page (no models, no workers loaded) |
| `/privacy` | Privacy page |
| `/app` | Library + "Add a video" (drop zone, YouTube link, Open a Pack) |
| `/app/lecture?id=<id>` | Processing view (while processing) → Workspace (when searchable) |
| `/app/youtube` | New YouTube lecture (link + transcript paste) |
| `/app/pack` | Open a Lecture Pack (also via file drop anywhere in `/app`) |
| `/lab` | Dev-only spikes + "Export lecture data" for evals. Excluded from production |
| `404` | Friendly not-found with links back |

Settings, Report a problem, keyboard help, Slides gallery and Revision sheet are **sheets/dialogs/panels**, not routes (the Revision sheet also has a print view at `/app/lecture?id=…&print=sheet&q=…`).

---

## 5. Processing pipeline

### 5.1 Decoding (`media.worker`)
- **Audio:** Mediabunny input from the `File` → audio track → decoded samples streamed in order → downmix to mono → resample to **16 kHz Float32** → emitted in ~30 s chunks with timestamps. Memory stays bounded (never one giant array). **(verify current Mediabunny API names with Context7)**
- **Frames:** sample every **2 s** (Accurate) or **3 s** (Fast) → draw to `OffscreenCanvas` at 640 px wide → send as `ImageBitmap`/`ImageData` transferable.
- **Fallbacks:** files < 20 min and codecs Mediabunny can't read → `decodeAudioData`; frames → hidden `<video>` seek + canvas (slower). Unsupported → `E_CODEC_UNSUPPORTED`.

### 5.2 Skip silence — VAD (`asr.worker` front stage)
- Silero VAD over the 16 kHz stream → speech regions (merge gaps < 0.6 s, pad 0.2 s each side, drop < 0.3 s).
- Only speech regions go to Whisper; each region keeps its original offset so timestamps map back exactly.
- Silence regions are saved (timeline gaps + "Skipped N min of silence" stat).

### 5.3 Transcription — ASR (`asr.worker`)
- Whisper via Transformers.js, `task: 'transcribe'` (never translate), `return_timestamps: true`, 30 s chunks with stride.
- Language: always auto, never forced to `hi` (it made 3 of 5 models loop in Spike A). Detect it **once per lecture** on the first ~60 s of speech and pass it to every window only if it is `en`. Output in other scripts (Urdu, Cyrillic, Chinese misfires) is removed by the junk filter. (DECISIONS 2026-12-14, 2026-12-15)
- **Repeat/junk filter** after every window: drop `nan`/`hah`/non-Latin-non-Devanagari runs, collapse 1–4-word phrases repeated > 3× in a row, clamp end ≥ start. VAD gating keeps silence away from the ASR.
- **Subject words:** Transformers.js 4.3.2 ignores Whisper `prompt_ids` (Spike E), so **post-correct** with the strict rule: terms < 4 letters never; the heard word must also be ≥ 4 letters; multi-word terms match an n-gram within 1 phonetic-key edit; single words only on an exact key match and only if the heard word appears < 3× in the transcript. Keep the original text for undo. (DECISIONS 2026-12-14, 2026-12-15)
- Emits segments live: `{start, end, text, lang}`; lines merged/split to ≤ ~15 s at sentence ends (`packages/core/segment`).
- ETA from the measured real-time factor.

### 5.4 Keyframes + change detection (`vision.worker`)
- Downscale each sampled frame to 64×36 grayscale; **dHash** (64-bit) + mean absolute difference vs the last *kept* frame. Keep the frame if it changed beyond the threshold (tuned in Spike C), else skip.
- **Slide grouping:** consecutive kept frames whose dHash distance is small and OCR text similarity is high belong to the same `slideGroupId`. The sharpest frame (Laplacian variance) of each group becomes `isSlideKeyframe` → used for Slides PDF and thumbnails.

### 5.5 OCR + tagging (`vision.worker`, Tesseract scheduler)
- Tesseract.js recognises kept frames → text + line boxes (`x, y, w, h, conf`). Lines with conf < threshold dropped.
- **Tag** each frame: `code` if code signals score high (brackets, `;`, `=`, `=>`, indentation pattern, keywords: `def for while return class import select from where group by join int print console function const let`), else `slide` if it has text, else `picture`.
- **Copy code layout:** indentation rebuilt from line `x` positions (cluster x-starts → indent levels), monospace assumption; light clean-up only (curly quotes → straight). Never "fix" code semantically.
- Screen segments: one per frame (or per slide group), `source: 'screen'`, `tag: code|slide`, start = frame time, end = next kept frame time.

### 5.6 Picture understanding — CLIP (`vision.worker`, GPU when available)
- Image embedding for every kept frame (and every slide keyframe) with the registry's CLIP model; stored on the frame.
- Query side: CLIP **text** encoder on the query (+ English expansions from subject words / abbreviations). Multilingual CLIP text encoder if an ONNX port exists **(verify via HF MCP)**; otherwise English text encoder and a help note.
- Scores are compressed (CLIP cosines cluster ~0.2–0.35): normalise **per lecture** (z-score over all frames) before thresholding.

### 5.7 Windows + text embeddings (`embed.worker`)
- Windows: ~25 s, 50% overlap, built from speech + screen segments; each window keeps `segmentIds`; `textPhonetic` = phonetic keys of its text.
- Multilingual sentence embeddings (registry) on each window, batched (16–32), normalised. Query embeddings use the same model (kept warm).

### 5.8 Topic segmentation (`packages/core/topics`)
- TextTiling-style on window embeddings: similarity between adjacent blocks (3 windows each side) → "depth" score → boundaries where depth > mean + 0.5·std, plus boundaries at slide-title changes; minimum segment 60 s.
- Each topic segment stores `start, end, centroid`, and a title if a slide title falls inside it.

### 5.9 Topic Index builder (`packages/core/topics`)
1. **Candidates:** slide titles (top-region OCR lines with the largest line height on slide keyframes) · key phrases (1–3-token n-grams, EN + Hinglish stopwords removed, scored TF-IDF across topic segments × embedding centrality) · subject-word terms present in the lecture.
2. **Merge** near-duplicates by phonetic key and embedding similarity (> 0.85).
3. **Keep** ~40–80 topics: slide titles always; phrases with ≥ 2 occurrences and good score.
4. For each topic run the normal search (§7) and store its moments `{start, end, depth}`.
5. `sortKey` = Roman phonetic lowercase (so Devanagari topics sort among Roman ones).

### 5.10 Indexing + search while processing (`index.worker`)
- Orama schema: `text`, `textPhonetic`, `embedding` (vector, dims from registry), `source`, `tag`, `start`, `end`, `windowId`, `topicSegmentId`.
- Windows are **inserted as they're produced** → the workspace can search immediately; the UI shows the processed range.
- Snapshot (persistence plugin) saved to Dexie every ~2 minutes of processed audio and at the end. On open: restore the snapshot (only our own snapshots — Packs are rebuilt, never deserialized; `docs/SECURITY.md` §5).

### 5.11 Orchestrator + scheduling (`packages/ml/orchestrator`)
- `processLecture(input, options)` returns a typed event stream:
  `{ type: 'stage' | 'progress' | 'segments' | 'frames' | 'windows' | 'checkpoint' | 'done' | 'error', … }`.
- **Accurate tier:** ASR continuously on the GPU; OCR on CPU in parallel; CLIP and text embeddings batched *between* ASR chunks (avoid GPU contention).
- **Fast tier:** audio pipeline first, then vision; smaller batches.
- **Checkpoints** (`docs/DATABASE.md`) after every chunk: `{stage, audioSec, frameSec, windowsDone}` → Resume continues from there.
- **Keep awake:** optional Screen Wake Lock while processing; re-acquire on visibility change.
- **Notify:** optional Notifications API on done/error (permission asked only when the user ticks "Notify me").
- **Background tabs:** warn that Chrome slows background tabs; keep the job alive; show progress in `document.title` ("42% · Kinora").
- **WebGPU device lost:** catch → switch to WASM for the rest, from the last checkpoint, and tell the user.
- **Cancel:** terminates workers cleanly, keeps what's saved (lecture becomes "Paused").

### 5.12 Fake provider (tests/CI)
`FakeMlProvider` implements every worker interface with canned segments, frames (tiny solid-colour bitmaps + fixture OCR text), embeddings (deterministic hash vectors) — instant, no downloads, used by all e2e tests.

---

## 6. Models, tiers, download

### 6.1 Model registry (`packages/ml/registry`)
Every model is a registry entry: `{ id, task, hfId, revision (pinned commit), dtype, device, sizeMB, tier, licence, notes }`. Nothing else in the code names a model. V3's Hinglish Whisper = one new entry.

**Chosen in Phase 1** (revisions, sizes and licences: `docs/spike-results.md` → Model registry):
| Job | Fast tier (+ CPU fallback) | Accurate tier |
|---|---|---|
| Speech → text | Hindi2Hinglish-**Swift** (our own ONNX export of `Oriserve/Whisper-Hindi2Hinglish-Swift`, Phase 3): WebGPU fp32, WASM q8 | `onnx-community/Whisper-Hindi2Hinglish-Apex-ONNX`, WebGPU q4f16. Language always auto |
| Voice detection | Silero v5 (`onnx-community/silero-vad` via Transformers.js) | same |
| Text embeddings (multilingual) | `Xenova/multilingual-e5-small`: WASM q8 118 MB | same model, WebGPU fp16 235 MB (index compatibility) |
| Pictures (CLIP) | `Xenova/siglip-base-patch16-224`: WASM q8 210 MB | same model, WebGPU fp16 407 MB |
| OCR | Tesseract.js `eng` (LSTM, best_int), skipped per lecture when 8 spread samples are < ~10 % readable | same |

- **One embedding model for all tiers**, stored per lecture (`models.embed`). Changing it later = migration that re-embeds.
- **e5 prefixes:** every window is embedded as `passage: <text>` and every query as `query: <text>`. The prefixes live in the model's registry entry and are applied by the one embed function in `packages/ml` (indexing, search and the Node eval runner all call it), never by callers.
- Pin `revision` for every model so a changed upstream repo can't silently change behaviour.

### 6.2 Device tiers (`packages/ml/device`)
- Request the adapter with `navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })` and log what it reports (vendor/architecture from `adapter.info`, limits, `shader-f16`). If it looks like an integrated GPU on a laptop that also has a dedicated one, show a tip on how to make the browser use the dedicated GPU (Windows Graphics settings → High performance).
- **Strong:** WebGPU adapter + good limits (`maxBufferSize`, `maxStorageBufferBindingSize`) + `deviceMemory ≥ 8` when exposed → Accurate.
- **Basic:** WebGPU but weak → Fast.
- **No WebGPU:** WASM, Fast, "This browser will be slower" notice.
- Result shown to the user, overridable in Settings, stored in `settings.tierOverride`.

### 6.3 Download manager
- Progress events per file (bytes, %), retry with backoff, uses the browser cache (Transformers.js cache) **(verify)**; "Remove downloaded models" in Settings clears it.
- On phones, ask before downloading the embedding model ("~N MB for smarter search — download now?").
- `env.allowLocalModels = false`; ORT wasm paths point to `/ort/` (self-hosted); Tesseract `workerPath`, `corePath`, `langPath` point to `/tesseract/`.
- Next.js config: stub server-only packages (`sharp`, `onnxruntime-node`) for the browser build as the Transformers.js docs say **(verify)**.

---

## 7. Search + All Moments (`packages/core/search`, `packages/core/moments`)

### 7.0 Phonetic key — `toPhoneticKey(text)` (used on indexed text AND queries)
1. **Devanagari → Latin** with a mapping table:
   - Consonants: क k, ख kh, ग g, घ gh, ङ n, च ch, छ chh, ज j, झ jh, ञ n, ट t, ठ th, ड d, ढ dh, ण n, त t, थ th, द d, ध dh, न n, प p, फ ph, ब b, भ bh, म m, य y, र r, ल l, व v, श sh, ष sh, स s, ह h.
   - Nukta: क़ k, ख़ kh, ग़ g, ज़ z, ड़ r, ढ़ rh, फ़ f.
   - Vowels / matras: अ a, आ ा aa, इ ि i, ई ी ee, उ ु u, ऊ ू oo, ऋ ृ ri, ए े e, ऐ ै ai, ओ ो o, औ ौ au.
   - ं ँ → n · ः → h · ् (halant) removes the inherent "a" · schwa deletion at word end and in common medial positions.
2. **Normalise Latin** (from step 1 and from typed text): lowercase, strip accents, then collapse spelling variants: `aa→a`, `ee→i`, `ii→i`, `oo→u`, `w→v`, `ph→f`, `z→j`, `q→k`, `ck→k`, `x→ks`, double letters → single, aspirates `kh/gh/chh/jh/th/dh/bh → k/g/ch/j/t/d/b`, `sh→s`, trailing `h` after vowels dropped.
3. One key per token → `textPhonetic`.
4. Unit tests: ≥ 40 real Roman ↔ Devanagari pairs (`paise kaise bachaye` ↔ `पैसे कैसे बचाएं`, `recursion ka base case` ↔ `रिकर्शन का बेस केस`, `bahut` ↔ `बहुत`, `zaroori`/`jaruri` ↔ `ज़रूरी`, `samajh` ↔ `समझ`…), tuned with Spike D data.

### 7.1 Query pipeline
1. **Normalise** (lowercase, strip punctuation, Unicode NFC).
2. **Phonetic key** per token (§7.0).
3. **Abbreviation / subject expansion:** `ACL` → also `anterior cruciate ligament`; `DBMS` → `database management system` (built-in lists in `packages/core/vocab/*.json` + the user's custom terms).
4. **Code detection:** code tokens (`select`, `group by`, `()`, `{`, `=>`, `for`, `def`) or words like *code, likha, wrote, query, function* → `codeBoost`.
5. **Embeddings:** text query embedding (multilingual) + CLIP text embedding (for pictures).

### 7.2 Scoring
- **Window ranking** = reciprocal-rank fusion (RRF, k = 60) of two lists: BM25 over `text` + `textPhonetic` (typo tolerance 1; query text + its phonetic key) and cosine(query, window embedding). Weights and k in `search/weights.ts`. Not Orama's `mode: 'hybrid'`: it min-max rescales each list per query, which dropped e5 Hit@3 from 0.94 to 0.65 in Spike D (`docs/spike-results.md`).
- **Screen boost:** screen segments matching code/slide text add to their windows (× `codeBoost` when set).
- **Picture score** per frame (z-scored CLIP); frames above the threshold add picture hits at their time.
- Keyword + phonetic results return **immediately**; meaning results merge in when the embedding model is warm (no blocking spinner).

### 7.3 From windows to moments (spans)
1. **Hits:** windows with score ≥ max(absolute floor, 0.6 × best score), plus picture hits.
2. **Merge** hits that overlap or are ≤ 20 s apart.
3. **Extend** each span left/right while neighbouring windows stay similar to the query (lower threshold) **and** stay inside the same topic segment. Cap at 12 min.
4. **Jump point** = start of the best-matching line inside the span, minus 2 s.
5. **Dedupe** spans that overlap > 50% (keep the stronger).

### 7.4 Depth label (explained vs mentioned)
Features per span: `duration`, `coverage` (share of its windows that are hits), `peak` and `mean` score, `teachCues` per minute, `exampleCues`, `screenBacking` (query on a slide/code/picture during the span), `speechMatch` (any speech hit), `repetition` (query term frequency).

- **Teach cues (EN + Hinglish, `vocab/cues.json`):** matlab, yaani, samjho, samajhte hain, dekho, basically, for example, let's understand, iska use, kyun, why, how, suppose, maan lo, jaise ki, simple words mein, question sentences.
- **Example cues:** code frame inside the span with the query term; "example", "maan lo", "suppose", concrete values; query ↔ answer patterns.

Initial rules (tuned with evals, final values logged in `docs/DECISIONS.md`):
- **SHOWN** — no speech match; screen or picture match only.
- **MENTIONED** — duration < 45 s, low coverage, few teach cues, or a single window followed by a topic change.
- **EXAMPLE** — example cues strong and duration ≥ 20 s.
- **EXPLAINED** — duration ≥ 45 s and (teach cues ≥ 1/min or screen backing) and coverage ≥ 0.5.

### 7.5 Sorting and output
- **Best explanation first** (default): `w1·peak + w2·log(1+duration) + w3·coverage + w4·teach + w5·screenBacking + depthBonus` (EXPLAINED > EXAMPLE > SHOWN > MENTIONED).
- **Time order**: by start.
- Returns up to **20 moments**: `{id, start, end, jumpAt, depth, tags[], score, preview{text, highlights[]}, frameId?}`.
- No reranker in V1 (Spike D: `cross-encoder/mmarco-mMiniLMv2-L12-H384-v1` gained 1 of 17 queries but took 1.4–1.9 s per search on WASM).

### 7.6 Latency budget
Index loaded → results in p50 < 150 ms, p95 < 300 ms (keyword stage < 50 ms). Search runs in `index.worker`; the UI debounces typing by ~120 ms.

---

## 8. Player + Play all (`apps/web/lib/player`)

```ts
interface PlayerAdapter {
  kind: 'file' | 'youtube';
  ready: Promise<void>;
  play(): void; pause(): void;
  seek(t: number, opts?: { play?: boolean }): void;
  getTime(): number; getDuration(): number;
  setRate(rate: number): void;
  onTime(cb: (t: number) => void): () => void;   // ~5–10 Hz
  onState(cb: (s: 'playing' | 'paused' | 'ended' | 'buffering') => void): () => void;
  destroy(): void;
}
```
- **FileAdapter:** `<video>`/`<audio>` with an object URL from the re-linked file.
- **YouTubeAdapter:** official IFrame Player API on `youtube-nocookie.com`; time by polling `getCurrentTime()` every 200 ms.
- **Play all controller:** a queue of moments in the current sort order. When `t ≥ moment.end − 0.15 s` → seek to the next `jumpAt`. Manual seek outside the queue → Play all pauses ("Play all paused · Resume"). Shows "2 of 7 · GROUP BY". Next / Previous / Stop. Ends with a soft "Done — 7 moments, 14 min".
- The V2 extension implements the same interface on YouTube's own page player.

---

## 9. App state (zustand)
`useLectureStore` (current lecture, lazy-loaded segments/frames) · `useSearchStore` (query, moments, activeIndex, sort, expansion chips) · `usePlayerStore` (time, state, playAll) · `useProcessingStore` (jobs, events, ETA) · `useSettingsStore` (persisted to Dexie `settings`). Stores hold plain data; side effects live in hooks/services.

---

## 10. Feature internals

| Feature | How |
|---|---|
| **Slides PDF** | Gallery of `isSlideKeyframe` frames (full JPEG); select/deselect; pdf-lib builds landscape pages, image fitted, optional footer with timestamp; file name `<lecture>-slides.pdf`. |
| **Revision sheet** | A print-styled view of the current moments: topic title, each moment (time, depth, highlighted excerpt, slide/code thumbnail), lecture link (YouTube `?t=`). **PDF via `window.print()`** with a print stylesheet (browser shapes Devanagari correctly). **Markdown** export via `packages/core/export`. |
| **Copy code** | From the frame's OCR lines with rebuilt indentation (§5.5); language guessed (sql/python/js/java/cpp/c) from keywords; Shiki highlights; "Best-effort copy — check before running". |
| **Fix a word** | Edit in place → update segment text + phonetic → re-embed affected windows → update Orama docs → save `corrections`. "Fix all N" finds the same token (phonetic key) across the lecture. Undo replays the correction log. |
| **Subject words** | Built-in lists in `packages/core/vocab/{general,sql,dsa,webdev,ml-ai,medical-physio}.json` (terms + abbreviations); user custom terms per lecture; used in ASR prompt/post-correction, query expansion, Topic Index boost. |
| **Lecture Packs** | Export/import as in `docs/DATABASE.md` §6; import runs in a worker; index rebuilt from data, never deserialized. |
| **Report a problem** | `lib/report` builds `{appVersion, route, browser, os, tier, webgpu, errorCode, errorMessage (sanitised)}` → preview dialog → opens `github.com/Krishna141414/kinora/issues/new?template=bug_report.yml&…` with fields prefilled by issue-form field ids **(verify)**; "Copy details" fallback. |
| **Analytics** | `<Analytics />` from `@vercel/analytics` in the root layout, not rendered when `settings.analyticsOptOut` is true. Page views only. |

---

## 11. YouTube mode
- Link → video id (regex, zod) → YouTubeAdapter.
- Transcript paste → `packages/core/parse` (YouTube copy formats, `.srt`, `.vtt`) → speech segments → windows → embeddings → topics → index → saved as `sourceType: 'youtube'`.
- No frames → no screen text, no pictures, no slides PDF, no copy code in this mode (the UI hides those tabs and says why).

---

## 12. Phone mode
- Phone = `(pointer: coarse)` and width < 768 px, or `navigator.userAgentData?.mobile`.
- Layout switches to the phone layouts in `docs/DESIGN_SYSTEM.md` §8.3.
- Processing own files is **blocked** with the friendly Pack message. Allowed: Library, Packs, YouTube mode, sample, search, Play all, Topic Index, revision sheet.
- Embedding model download asked first; keyword + phonetic search work without it.

---

## 13. Performance budgets
| Thing | Budget |
|---|---|
| Landing first-load JS | ≤ 170 KB gzip; LCP < 2.5 s; no models/workers |
| App shell first-load JS (no workers/models) | ≤ 250 KB gzip |
| Main thread during processing | no long tasks > 200 ms |
| Transcript of a 3-hour lecture | smooth scroll (virtualised) |
| Search | see §7.6 |
| Memory while processing 3 h | bounded: streaming audio, 640 px frames, batches |
| Storage per hour of lecture | ~20–25 MB (`docs/DATABASE.md` §7) |

---

## 14. Errors (one map, used by UI and Report)
| Code | User sees | Action |
|---|---|---|
| `E_CODEC_UNSUPPORTED` | "This file type can't be read in the browser." | Convert to MP4 guide |
| `E_FILE_TOO_LONG` | "Kinora handles up to 3 hours." | — |
| `E_MODEL_DOWNLOAD` | "The AI model didn't download." | Retry |
| `E_WEBGPU_LOST` | "Graphics reset — continuing in slower mode." | Auto-continue |
| `E_OUT_OF_MEMORY` | "This laptop ran out of memory." | Switch to Fast mode + resume |
| `E_STORAGE_QUOTA` | "Your browser storage is full." | Library → delete old lectures |
| `E_PACK_INVALID` | "This Pack can't be opened." | — |
| `E_YT_LINK` / `E_TRANSCRIPT_PARSE` | Specific fix-it text | Guide |
| `E_RELINK_MISMATCH` | "That's a different file." | Pick again |
Every error screen has **Report a problem** with the code.

---

## 15. Security headers
See `docs/SECURITY.md` §3 (CSP, headers in `vercel.json`, self-hosted wasm, COOP/COEP decision).

---

## 16. Deployment
- Vercel project `kinora`, root directory `apps/web`, framework Next.js, output = static export.
- Every branch → preview URL; `main` → production. Instant rollback in the dashboard.
- Web Analytics enabled in the Vercel dashboard (Krishna clicks "Enable" once) + `<Analytics/>`.
- No environment variables needed (no keys exist).

---

## 17. Extension points for V2 / V3
- `packages/core` and `PlayerAdapter` are reused by `apps/extension` (V2).
- Product components move to `packages/ui` at the start of V2 (one refactor PR, screenshot tests must stay identical).
- Dexie: V2 adds `notes`, `flashcards`, `quizzes`, `chats` via `version(2)`. V3 adds `courses`, `courseLectures`.
- Model registry: V3 adds the fine-tuned Hinglish Whisper entry; lectures keep the model they were processed with.
- Chat (V2) answers from moments retrieved by the same search engine (RAG over the lecture), with timestamp citations.

---

## 18. Decisions already made (seed for `docs/DECISIONS.md`)
| Decision | Why |
|---|---|
| In-browser AI, no backend | ₹0 at any scale, private |
| Static export on Vercel | Free, previews, rollback |
| Orama hybrid + phonetic key | Hinglish spelling + meaning in one engine |
| Spans + depth labels instead of single hits | Users want every explanation, not the first keyword |
| CLIP on changed frames only | Picture search at low cost |
| pdf-lib for slides, print for revision sheet | Devanagari shaping |
| Packs rebuild the index on import | Never deserialize untrusted index data |
| One embedding model across tiers | Index compatibility |
| COOP/COEP off by default | Keeps the YouTube embed working (`SECURITY.md` §3.3) |
