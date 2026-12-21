# Spike results — Phase 1

> Numbers from Krishna's laptop, raw JSON in `evals/private/spikes/` (gitignored). Plan: `docs/plans/phase-1.md`. Summary and model registry first, then the details per spike.

**GPU adapter (every run):** vendor `nvidia`, architecture `blackwell` (RTX 5060 Laptop), `shader-f16` yes, maxBufferSize 2 GiB, 16 GB device memory, 24 threads. Chrome 158, separate lab profile.

## Summary and model registry (Task 10)

| Spike | Picked | Key number | Why |
|---|---|---|---|
| A speech | **Apex** accurate, **Swift** fast + CPU | Apex RTF 0.22, EN WER 0.127; Swift GPU RTF 0.06–0.10, WASM 0.16–0.49 | Only Hindi2Hinglish models keep Hinglish words; others translate them into English |
| B decode + VAD | Mediabunny streaming, **Silero v5** | 257 ms per audio minute; Silero cuts 2× more silence than vad-web | Swift invents thousands of words in silence; one ONNX Runtime |
| Long run (53 min) | no mitigation needed | GPU memory flat over 127 windows; WER 0.234 → 0.180 with a loop/junk filter | Phase 3 ships the filter |
| C frames, OCR, CLIP | change detection (screen) / 15 s (camera); Tesseract eng with invert-if-dark + per-lecture auto-skip; **SigLIP-B16** everywhere | slides 5/5 exact; OCR tag accuracy 0.71; SigLIP P@5 0.69 vs 0.58 | |
| D search | **e5-small**, RRF (k = 60), no reranker | Hit@3 0.94 over 17 queries | Orama hybrid hurts e5 (0.65); reranker 1.4–1.9 s per query on WASM |
| E subject words | strict post-correction (no prompting possible) | SQL: 0 wrong rewrites, recall 0.68 → 0.76 | a wrong rewrite is worse than a missed fix |
| F PDFs | browser print for text PDFs; pdf-lib for image PDFs | Slides PDF 20 pages in 0.7 s | pdf-lib's Devanagari text layer is in visual order |
| G storage | Dexie + Orama `json` snapshot | real 6.96 MB per lecture hour; reopen 45 ms | `binary` snapshot crashes on a lecture-sized index |

### Model registry (seeds `packages/ml/registry`, ARCHITECTURE §6.1)
Every revision is a pinned commit. Sizes are the ONNX + tokenizer files for that dtype, in MiB as the lab measured them (Hugging Face lists bytes: Apex's two ONNX files are 600.8 MB = 573 MiB).

| id | task | hfId @ revision | device · dtype | size | tier | licence |
|---|---|---|---|---|---|---|
| `asr-apex` | speech → text | `onnx-community/Whisper-Hindi2Hinglish-Apex-ONNX` @ 805e451 | webgpu · q4f16 (encoder + merged decoder) | 577 MB | accurate | Apache-2.0 |
| `asr-swift` | speech → text | our own ONNX export of `Oriserve/Whisper-Hindi2Hinglish-Swift` (Phase 3 step 1; lab used `Hirecentive-D3l/Whisper-Hindi2Hinglish-Swift-ONNX` @ 5f3742e, never shipped) | webgpu · fp32 / wasm · q8 | 281 / 102 MB (lab port) | fast + CPU fallback | Apache-2.0 |
| `vad-silero` | voice detection | `onnx-community/silero-vad` @ e71cae9 (v5) | wasm · fp32 | 2.2 MB | both | MIT |
| `embed-e5-small` | text embeddings (384-dim, `query: ` / `passage: ` prefixes) | `Xenova/multilingual-e5-small` @ 761b726 | webgpu · fp16 / wasm · q8 | 235 / 118 MB | both | MIT |
| `clip-siglip-b16` | pictures (768-dim) | `Xenova/siglip-base-patch16-224` @ 4649052 | webgpu · fp16 / wasm · q8 | 407 / 210 MB | both | Apache-2.0 |
| `ocr-eng` | screen text | Tesseract.js 7.0.0 + `@tesseract.js-data/eng` 4.0.0_best_int (LSTM, OEM 1) | wasm | 3 MB data + 2.9 MB core | both | Apache-2.0 |

Runtime: `@huggingface/transformers` 4.3.2 (bundles `onnxruntime-web` 1.31.0-dev.20260914). Self-hosting the ORT WASM files and the Tesseract worker/core/language data is Phase 3 (the lab loaded them from `cdn.jsdelivr.net`, which the CSP will not allow).

## Spike C — CLIP (pictures and diagrams)

### MobileCLIP2-S2 load failure (2026-12-14)
- **What happened:** all 3 prefetch passes showed `error` for `mobileclip2-s2` (webgpu, fp32). The JSON had `ModelFileNotFoundError` for `.../plhery/mobileclip2-onnx/resolve/<rev>/onnx/onnx/s2/vision_model.onnx`.
- **Cause (ours, not the model's):** Transformers.js 4.3.2 always puts its `onnx/` subfolder in front of `model_file_name`, and our spike passed `onnx/s2/vision_model`, so the path became `onnx/onnx/…`. The repo has the files at `onnx/s2/{vision,text}_model.onnx` (143 MB + 254 MB, fp32 only).
- **Fix:** `model_file_name: 's2/vision_model'` / `'s2/text_model'` in `apps/web/app/lab/spikes/clip.ts`.
- **Load:** fixed. MobileCLIP2-S2 downloaded and loaded in 249 s (download included, ~400 MB).
- **Inference: failed on all 5 timed rows** with `OrtRun … invalid dimensions for input: input_ids, index 1, Got: 10`. The ONNX text model expects a fixed token length (most likely 77, OpenCLIP's context length), and the spike pads only to the longest query. **Dropped without more debugging, as Krishna asked.** If it's ever revived, the first thing to try is `padding: 'max_length', max_length: 77` (the same treatment SigLIP gets). Its apple-amlr licence was a likely blocker anyway.

### Timed comparison (2026-12-14, 5 clips, 95 frames, 9 picture queries, warm cache)
| Config | P@5 raw cosine | P@5 per-lecture z | P@5 margin over unrelated bank | ms/frame | ms/query | load (warm) | GPU peak (incl. ~100–140 baseline) | Download | Licence |
|---|---|---|---|---|---|---|---|---|---|
| clip-b32 WebGPU fp16 | 0.578 | 0.267 | 0.600 | 42.6 | 7.0 | 1.8 s | 464–696 MiB | 303 MB | MIT |
| clip-b32 WASM q8 | 0.600 | 0.200 | 0.533 | 140.6 | 11.4 | 1.5 s | — (CPU) | 153 MB | MIT |
| **siglip-b16 WebGPU fp16** | **0.689** | 0.267 | **0.622** | 53.5 | 11.1 | 2.1 s | 723–1057 MiB | 407 MB | Apache-2.0 |
| mobileclip2-s2 WebGPU fp32 | — | — | — | — | — | — | — | ~400 MB | apple-amlr |

- **Picked (approved by Krishna 2026-12-14):** SigLIP-B16 fp16 on WebGPU. It is best on raw cosine (+5 hits out of 45 vs clip-b32) and on the bank margin, costs +11 ms/frame (≈ 3 s more per lecture hour at 240 frames) and +104 MB download.
- **WASM:** SigLIP-B16 q8 too (see the CPU check below).
- **Scoring:** the per-lecture z-score is worst for every model, so don't use it. Raw cosine and the bank margin are close, and the bank margin also gives a "nothing matches" cut-off, so use it.
- **Caveat:** 9 queries over 95 frames is a small sample (the gap is 5 hits). The Phase 17 eval set re-checks this with more picture queries. Both models are English-only on the text side, so Hinglish picture queries need the query translated or matched against the English description bank (Spike D follow-up).

### CPU fallback check: SigLIP-B16 vs clip-b32, both WASM q8 (2026-12-14)
Krishna's original rule: SigLIP on WASM under ~300 ms/frame → SigLIP everywhere; otherwise clip-b32 q8 stays the CPU fallback. Same session, 4 screen clips + long-algo 0–600 s (camera footage, 10 labelled frames).

| Config | ms/frame | ms/query | P@5 raw, all (52 frames, 8 queries) | screen only (42 / 5) | camera only (10 / 3) | Download |
|---|---|---|---|---|---|---|
| siglip-b16 WASM q8 | **522** | 150 | 0.475 | 0.64 | 0.20 | 210 MB |
| clip-b32 WASM q8 | **160** | 11.5 | 0.400 | 0.64 | 0.20 | 153 MB |

- **Outcome (Krishna, 2026-12-14): SigLIP-B16 everywhere** (WebGPU fp16, WASM q8). SigLIP on WASM misses the ~300 ms/frame bar (522 ms), but Krishna changed the rule: ~1.5 extra min per lecture hour is small next to CPU transcription, CPU accuracy is equal, and one model keeps every Pack compatible. Frame vectors still store their model id (future-proofing); no re-embed / mismatch flow in V1. clip-b32 is not used.
- On the CPU the accuracy gap mostly disappears: equal on screen recordings (0.64), and SigLIP's overall lead (0.475 vs 0.400) comes from the mixed queries. Camera footage scores low for both (0.20). With only 3 queries over 10 frames, that number says little beyond "pictures in a filmed lecture are hard".
- For scale: at 240 frames per lecture hour, SigLIP on WASM is ~125 s per hour vs ~38 s for clip-b32, while CPU transcription (Swift WASM) is 10–30 min per hour.

## Spike A — transcription

Warm cache, one fresh Chrome per row. RTF = transcribe time ÷ audio length (lower is faster; 1.0 = real time). WER only on long-algo 0–600 s against `long-algo.srt` (the short clips have no reference transcript). Rule (Krishna, 2026-12-14): a WASM row slower than the CPU-fallback bar (~1.5× faster than real time, RTF ≤ ~0.67) is marked **too slow** and its 10-minute row skipped.

### Candidates (all Apache-2.0)
| Config | Model (revision) | Device, dtype | Download | GPU peak |
|---|---|---|---|---|
| base | `onnx-community/whisper-base` @ 27a07b4 | WebGPU fp32 enc / q4 dec · WASM q8 | 199 MB · 76 MB | ~0.9–1.0 GB |
| small | `onnx-community/whisper-small` @ 36050c4 | WebGPU fp16 enc / q4 dec · WASM q8 | 393 MB · 240 MB | ~1.4–1.6 GB |
| turbo | `onnx-community/whisper-large-v3-turbo` @ 360ebcd | WebGPU q4f16 | 540 MB | ~1.5 GB |
| **Apex** | `onnx-community/Whisper-Hindi2Hinglish-Apex-ONNX` @ 805e451 (turbo fine-tune, 809 M) | WebGPU q4f16 | 577 MB | ~1.3–1.5 GB |
| zero | `onnx-community/zero-stt-hinglish-ONNX` @ 81aea8d | WebGPU fp16 enc / q4f16 dec | 940 MB | ~2.2–2.6 GB |
| **Swift** | `Hirecentive-D3l/Whisper-Hindi2Hinglish-Swift-ONNX` @ 5f3742e (whisper-base fine-tune, 73 M; community ONNX port) | WebGPU fp32 · WASM q8 | 281 MB · 102 MB | ~0.9–1.0 GB |

### Speed (RTF) and English WER
| Config | GROUP BY (EN, 2:53) | GROUP BY HINGLISH (2:35), auto | long-algo 0–600 s | **WER long-algo** |
|---|---|---|---|---|
| base WebGPU fp32 | 0.075 | 0.076 | 0.086 | 0.115 |
| base WebGPU fp16 enc | 0.067 | — | — | — |
| base WASM q8 | 0.263 | — | 0.291 | 0.165 |
| small WebGPU | 0.168 | 0.103 | 0.213 | 0.115 |
| small WASM q8 | **2.50: too slow for CPU fallback** (10-min row skipped) | — | skipped | — |
| turbo WebGPU | 0.258 | 0.342 | 0.238 | **0.079** |
| Apex WebGPU | 0.227 | 0.232 | 0.221 | 0.127 |
| zero WebGPU | 1.817 | 1.576 | 1.091 | 0.150 |
| Swift WebGPU fp32 | **0.058** | 0.071 | 0.096 | 0.150 |
| Swift WASM q8 | 0.170 | 0.158 | 0.489 | 0.147 |

**COOP/COEP (cross-origin isolation → multi-threaded WASM), 2026-12-15:** Swift WASM q8 on long-algo 0–600 s, same profile: RTF **0.489** normal vs **0.095** isolated (293 s → 57 s), **5.1× faster**, WER identical (0.147). SECURITY §3.3's condition is met (DECISIONS 2026-12-15).

Whole path for a 10-minute slice (decode + load + transcribe): Swift GPU 69 s, base GPU 62 s, Apex 143 s, turbo 153 s, Swift WASM 304 s, base WASM 186 s.

### Hinglish (GROUP BY HINGLISH, judged by reading the output; side-by-side in `evals/private/spikes/hinglish-side-by-side.md`)
| Config | auto language | forced `hi` |
|---|---|---|
| base, small, turbo | **Translate into English.** The Hinglish words are lost (e.g. "kitne paise kharch" becomes "how much the customer spent") | base and small **loop** ("group by group…", "आप आप आप…") |
| **Apex** | **Clean Roman Hinglish**, SQL terms right | loops later in the clip (Devanagari "बब" and ~300 repeats of a Cyrillic syllable) |
| zero | Roman Hinglish, slips into Devanagari near the end | ~58 % Devanagari, ~42 % Latin |
| **Swift** | Roman Hinglish, more mis-hearings ("rows" → "roz"/"rose"; on WASM "SQL mein" → "iske lie main") | no loop, but drops a whole sentence |

**Rule: never force `hi`. Use auto language detection.** Forcing `hi` broke 3 of 5 models.

### Picked (approved by Krishna 2026-12-14)
- **Accurate tier: Apex** (WebGPU q4f16, 577 MB). Best Hinglish by far, English WER 0.127, ~4.5× faster than real time.
- **Fast tier + CPU fallback: Swift** (WebGPU fp32 281 MB, ~10–17× faster than real time; WASM q8 102 MB, RTF 0.16–0.49). Same family as Apex (Roman Hinglish out), so search behaves the same on both tiers. On WASM it beats whisper-base on English too (WER 0.147 vs 0.165), and base can't do Hinglish.
- **Dropped:** whisper-small (no better than base on English WER, translates Hinglish, too slow on WASM); zero-stt (slow even on GPU, 940 MB); whisper-base (translates Hinglish).
- **No turbo / "English-only" mode in V1** (Krishna): turbo has the best English WER (0.079) but translates Hinglish; language stays on auto always.
- **Supply chain:** the Swift ONNX port is from a small third-party account. Phase 3 starts by exporting `Oriserve/Whisper-Hindi2Hinglish-Swift` to ONNX ourselves and checking it matches the port (`docs/plans/v1-plan.md` Phase 3); the third-party port is never shipped.
- `transformers.js` 4.3.2 ignores Whisper `prompt_ids`, so subject-word prompting isn't available (Spike E uses post-correction instead).
- Metric bug fixed during the spike: the Devanagari share left vowel signs (Unicode marks) out of the denominator, so it read 1.46. Shares above were recomputed from the stored text.

## Task 5 — long run, `long-algo.mp4` full 53:21 (2026-12-14)

Charger in, ASUS Turbo, laptop left alone. All 4 runs: NVIDIA adapter, no sample gaps → valid.

### Run 1: Apex + Silero, full file, no mitigation
| | |
|---|---|
| Decode (streaming) / VAD | 11.9 s / 20.7 s |
| Regions → windows | 585 → 127 |
| Transcribe (speech only) | 715 s, **RTF 0.224** (≈ 13.5 min per lecture hour on this laptop) |
| Whole path incl. lab silence test | 1107 s (silence test 343 s; production skips it → ≈ 12.7 min) |
| **GPU memory** | 1278 MiB after window 1, 1384 at window 64, 1350 at window 127: **flat, no leak** → Run 2 (dispose every N) not needed |
| Chrome private memory | 3.3–3.6 GB flat during transcription. A 5.3–5.7 GB peak only when the lab's silence test loaded Apex a second time |
| **WER, full file** | **0.234** (sub 718, del 376, ins 545) |
| WER after an offline loop/junk filter | **0.180** |

WER per 10 minutes (raw → filtered): 0–10 0.144 → 0.140 · 10–20 0.171 → 0.162 · 20–30 **0.302** → 0.260 · 30–40 0.203 → 0.158 · 40–50 **0.385** → 0.187 · 50–53 0.120 → 0.120.

- **The WER rise is repetition loops, not drift.** Near-repeated 6-grams per 10 min: 31 / 130 / 39 / 243 in the 10–50 min slices; e.g. "I am." repeated ~70 times at ~45 min. 545 insertions.
- **Wrong-language windows:** 13 non-Latin runs (Russian "в в в…", "в поряд" ×5, Chinese at ~26 min), 145 letters.
- **Silence:** 563 s in 190 gaps; Apex emitted 240 junk tokens there ("nan" 120, "hah" 38, "Alright." 3).
- The filter used offline (drop `nan`/`hah`/`h` tokens and non-Latin/Devanagari words; collapse any 1–4-word phrase repeated > 3 times in a row) recovers most of it. **Phase 3 must ship that filter** and should also try decoder settings against loops (repetition penalty / no-repeat n-gram, and re-decoding a window whose output compresses too well) plus one language detection per lecture.
- **Transcript rerun (Krishna's "rerun", same Turbo setup):** the first run didn't save timed segments (fixed in `6e2c268`), so Run 1 was repeated transcript-only. Valid (NVIDIA, no gaps); **identical text** (7258 words, WER 0.234), RTF 0.262, GPU peak 1543 MiB, Chrome ≤ 4.4 GB. 318 segments, but 83 had reversed or out-of-order timestamps, all on junk (runs of commas/dots, "nan", "в в в"). After the junk filter: **143 clean segments, 6661 words, 0 timestamp problems**, saved as `evals/private/spikes/long/run1-segments.json` for Tasks 6 and 9. **Phase 3: filter junk before using timestamps, and clamp end ≥ start.**

### Run 3: vision, fixed 15 s sampling (camera footage), 214 frames
| Step | Per frame | Per lecture hour (240 frames) | Notes |
|---|---|---|---|
| Frame grab (480p) | 5.2 ms | ~1 s | |
| OCR (eng, invert-if-dark, native size) | 98 ms | ~24 s | **useless here:** mean readable share 3 %, 2 of 214 frames ≥ 50 % readable; tags 187 picture / 27 slide |
| SigLIP-B16 WebGPU fp16 | 24 ms | ~6 s | load 2.5 s, 8 ms per query; GPU 168 → 839 MiB |

- **Phase 3: decide OCR per lecture automatically (Krishna, 2026-12-14)**, not with a fixed "camera video" rule. Run OCR on **8 frames spread evenly across the lecture**; if their mean readable share is **under ~10 %**, skip OCR for that lecture. It saves little time, but it keeps junk text out of the search index.
  - **Don't sample the first frames.** long-algo's title card is readable (0 s: 0.57, 15 s: 0.67), so a "first few frames" check would wrongly keep OCR on. Evenly spread samples: long-algo 5/8/12 samples → mean 0.00/0.03/0.02. Screen clips (invert-if-dark, native size): CODECLIP 0.45, GROUP BY 0.56, GROUP BY HINGLISH 0.64, Recursion 0.50, lowest single frame 0.27, so the 10 % bar has a wide margin.
  - Cost: 8 OCR frames ≈ 1 s.
  - Risk: a mostly-camera lecture with a few slide cut-ins would lose OCR on those slides. Phase 3 can re-check later frames that the change detector marks as a big change, if this shows up in the evals.
- Saved for Tasks 6 and 9: `evals/private/spikes/long/` (run1 text, frames, OCR, SigLIP vectors).

## Spike B — decode, VAD, fallbacks

### Decode
| Path | Time | Memory | Verdict |
|---|---|---|---|
| Mediabunny `AudioSampleSink` → downmix → polyphase resample to 16 kHz (streaming) | 257 ms per audio minute | 481 MB Chrome | ✅ **production path** |
| `decodeAudioData` on the whole 53 min file | 5.6 s | 1.17 GB PCM, 1.34 GB Chrome peak | only for files < 20 min (fallback) |
| `<video>` seek + canvas (frames fallback) | 9 ms/frame at 480p, 30 ms (p95 56) at 1080p | — | fallback when WebCodecs can't decode the video |

Track picking: long-algo has an `mp4v` video track Mediabunny can't decode; `pickDecodableTracks` skips it and uses the `avc1` + AAC tracks.

### VAD (voice activity detection)
| | Silero v5 via Transformers.js | `@ricky0123/vad-web` 0.0.31 |
|---|---|---|
| Speed (long-algo 0–600 s, WASM) | ~410 ms per audio minute | ~212 ms per audio minute |
| Regions (long-algo 0–600 s) | 107 | 15 |
| Speech share: long-algo 0–600 s / GROUP BY HINGLISH | 82 % / 77 % | 94 % / 97 % |
| Runtime | same ONNX Runtime as Whisper | brings a **second** onnxruntime-web (1.31.1) + legacy Silero v4 |
| Licence | MIT | ISC |

**Picked: Silero via Transformers.js** (2026-12-14, pipeline test below). vad-web was uninstalled.

### Pipeline dry run + silence test (long-algo 0–600 s and GROUP BY HINGLISH, WebGPU)
Path: streaming decode → VAD → neighbouring regions joined into windows ≤ 28 s (a longer region goes to the ASR whole; the pipeline's own 30 s chunks with stride handle it) → ASR with segment timestamps. Silence test: a **separate** run on the same model transcribes only the gaps ≥ 1 s that VAD called silence; any words there are invented.

| Model + VAD (long-algo 0–600 s) | regions → windows | speech RTF | whole path | WER (whole-file run) | silence ≥ 1 s | invented words in silence | GPU memory over 24 windows |
|---|---|---|---|---|---|---|---|
| Apex + Silero | 107 → 24 | 0.174 | 149 s | 0.144 (0.127) | 69 s in 25 gaps | 25: one junk token per gap ("nan", "hah") | 1300 → 1384 MiB by mid-run, then flat |
| Apex + vad-web | 15 → 14 | 0.189 | 138 s | 0.136 (0.127) | 32 s in 10 gaps | 10: one junk token per gap | 1258 → 1340 MiB, then flat |
| Swift + Silero | 107 → 24 | 0.041 | 130 s | 0.135 (0.150) | 69 s in 25 gaps | **3342: loops "haan haan haan…" in 15 of 25 gaps** | ~900–916 MiB, flat |

GROUP BY HINGLISH (Apex): Silero 25 regions → 6 windows, RTF 0.139, 8 junk tokens in 28 s of silence; vad-web 7 → 4, RTF 0.185, 2 junk tokens in 2 s.

- **VAD: Silero.** It removes about twice as much silence as vad-web (69 s vs 32 s on long-algo), and that matters because Swift loops on silence. It uses the same ONNX Runtime as Whisper (vad-web brings a second one plus a legacy model). WER difference 0.008 is noise. vad-web is 2× faster at VAD itself (212 vs 410 ms per audio minute ≈ 10 s per lecture hour), not worth a second runtime.
- **Silence must never reach the ASR**, Swift above all: on 69 s of silence it invented 3342 words. Apex only emits one junk token per gap.
- **Junk filter needed** (Phase 3): drop ASR segments that are only `nan`/`hah`/`h`/`…`/U+FFFD, and collapse a word repeated more than ~4 times in a row. "nan" also shows up at a few window edges inside speech.
- **No GPU memory growth per window** with segment timestamps on (24 windows, Apex and Swift): memory settles after the first windows and stays flat. Task 5 checks it over 53 minutes.
- **Language misfires on short windows:** with auto language, a few short windows come out in another script ("И я сайд" mid-lecture; 7–9 such letters per 10 min for Apex, 0 for Swift). Small, but Phase 3 should detect the language once per lecture on a longer stretch (e.g. the first ~60 s of speech) and pass it per window only if it is `en` (forcing `hi` loops, Spike A).
- **Cutting a long region ourselves is wrong.** The first run cut long regions into 28 s pieces with 2 s overlap and joined them with `dedupeSeam`. The seams came out duplicated and garbled (vad-web WER 0.352, 241 near-repeated 4-grams), because segment-level timestamps are too coarse to match words. Fixed by passing long regions whole. `dedupeSeam` stays in the lab, unused.
- Pipeline WER vs whole file: Apex slightly worse (0.144 vs 0.127; short windows lose context), Swift better (0.135 vs 0.150; no silence to loop on).

## Spike C — frames and OCR

### Frame sampling and change detection
- Grabbing one frame: 11–19 ms.
- **Screen recordings** (dHash hamming ≥ 8 or mean abs diff ≥ 12, small changes kept only after 20 s, 2 s step): Recursion kept 5/5 slides exactly, CODECLIP 29 frames, GROUP BY 5.
- **Filmed lectures** (long-algo, camera on a chalkboard): median hamming 22 between frames 2 s apart, so change detection keeps far too many (1582 per hour). **Rule:** if the median hamming over the first samples is above ~12, switch to fixed 15 s sampling.

### OCR (Tesseract.js, English, 42 labelled frames from 4 screen clips, confidence ≥ 70)
| Pre-processing | code/slide tag accuracy | ms per frame |
|---|---|---|
| none, native size | 0.60 | 818 |
| **grayscale + invert when mean luma < 128, native size** | **0.71** | **573** |
| invert + upscale 1.5× | 0.57 | 1230 |

Picked: grayscale + invert-if-dark at native size, no upscale. Remaining errors: sparse code frames tagged as slides, and Recursion slides with code-like text tagged as code. OCR is useless on the 480p camera lecture (2 % of frames readable), so there CLIP does the work.

## Spike F — Slides PDF and Devanagari print
- **Print (browser print-to-PDF, Chrome):** Devanagari shaping and the text layer are correct. ✅ This is the route for transcript PDFs.
- **pdf-lib + fontkit:** the glyphs look right, but the text layer comes out in visual order (copy-paste and search break for Hindi). So pdf-lib is only used for image PDFs.
- **Slides PDF** (pdf-lib `embedJpg`, frames at 1280 wide, JPEG quality 0.82) on CODECLIP: 20 pages in 0.7 s, 872 KB, no network requests.
- fontkit is lab-only. Krishna decides before it goes into the real feature.

## Spike G — storage (synthetic data at 60-minute counts)
| | long-algo (camera thumbs) | CODECLIP (screen thumbs) |
|---|---|---|
| IndexedDB per lecture hour | 14.5 MB | 12.0 MB |

Budget (DATABASE §7) is 15–30 MB per hour: ✅. Biggest part is frames (8.9 MB: 320 px WebP thumbs 4.5 KB avg, 1280 JPEG keyframes 51 KB). Reopen → first search result: **46 ms** (open 29 ms + Orama restore 15 ms). Orama `binary` persistence crashes on a lecture-sized index ("Too deep objects in depth 101"), so **use `json`** (11.2 MB, persist 26 ms, restore 12 ms).

### Re-run with long-algo's real data (2026-12-14)
Real 143 clean Apex segments (53:21), 256 windows built from them (25 s, 50 %; window vectors still random 384-dim, same size), 214 frames at 15 s with their **real SigLIP-B16 vectors (768-dim)**, no OCR (auto-skipped on camera video), no slide keyframes (camera lecture). NVIDIA adapter, no sample gaps.

| Part | Rows | IndexedDB |
|---|---|---|
| segments | 143 | 0.18 MB |
| windows (text + f32 vectors) | 256 | 0.78 MB |
| int8 vectors only | 256 | 0.20 MB |
| frames (320 px WebP thumb 4.9 KB avg + SigLIP vector) | 214 | 1.87 MB |
| Orama snapshot (`json`, 10.7 MB as a string) | 1 | 3.15 MB |
| **Total** | | **6.2 MB → 6.96 MB per lecture hour** |

- **About half the synthetic estimate** (14.5 MB/h): real speech gives fewer, shorter segments (143 vs ~640), a camera lecture has no OCR text and no 1280 px keyframes, and frames are 214 instead of 900. A screen-recorded lecture with OCR and slide keyframes will land nearer the synthetic 12 MB/h. Both are within the DATABASE §7 budget (≤ 30 MB/h).
- The Orama snapshot is now the biggest part (half the total). It compresses well in IndexedDB (10.7 MB string → 3.15 MB on disk).
- **Reopen → first search result: 45 ms** (open 27 ms + Orama restore 17 ms); `binary` still crashes ("Too deep objects"), so `json` stays.

## Spike B — codecs (open row closed 2026-12-14)
`VideoDecoder/AudioDecoder.isConfigSupported` + Mediabunny `canDecode`. No GPU numbers from Edge or Firefox.

| Codec | Chrome 158 | Edge 159 | Firefox 162 |
|---|---|---|---|
| H.264 `avc1` | ✅ | ✅ | ✅ |
| HEVC `hvc1` | ✅ | ✅ | ❌ |
| VP9 `vp09` | ✅ | ✅ | ✅ |
| AV1 `av01` | ✅ | ✅ | ✅ |
| MPEG-4 Part 2 `mp4v` | ❌ | ❌ | ❌ |
| AAC, Opus, MP3, FLAC | ✅ | ✅ | ✅ |

All 5 test clips (H.264 + AAC) decode in all three browsers; long-algo's second `mp4v` video track is skipped everywhere. **For the app:** an HEVC file in Firefox needs a clear "this browser can't read this video, try Chrome or Edge" message, not a silent failure.

## Spike D — Hinglish search (2026-12-14)

Transcripts: Apex + Silero timed segments for all 5 clips (the short clips were re-run for timestamps; junk-only segments dropped). Screen text: Tesseract OCR (invert-if-dark, native size, confidence ≥ 70) for the 4 screen clips, indexed as separate screen windows; long-algo has no OCR (camera lecture, auto-skip rule). Windows 25 s, 50 % overlap → 369 windows (long-algo 255). Search runs inside one lecture, like the app. All runs: NVIDIA adapter, no sample gaps.

**Apex wrote the Hinglish clip entirely in Roman script**, so both Devanagari queries are cross-script. Real mishearings the search had to get past: "group buy", "Rose" (rows), "wear" (where), "call stake", "concourse"/"conker" (conquer), "Fibonaki".

### Queries (approved by Krishna 2026-12-14, with cc1, cc2 and neg1 added at his request)
| # | Kind | Lecture | Query | Target |
|---|---|---|---|---|
| en1 | English | long-algo | what is a peak in a 2D matrix | 36:15–37:32 |
| en2 | English | long-algo | greedy ascent algorithm | 37:41–42:01 |
| en3 | English | long-algo | divide and conquer for 1D peak finding | 24:36–31:57 |
| en4 | English | long-algo | recurrence relation T of n | 32:08–34:46 + 51:09–52:49 |
| en5 | English | GROUP BY | difference between WHERE and HAVING | 2:29–2:52 |
| hi1 | Roman Hinglish | GROUP BY HINGLISH | group by kya karta hai | 0:01–0:47 |
| hi2 | Roman Hinglish | GROUP BY HINGLISH | having aur where mein farak | 2:09–2:33 |
| hi3 | Roman Hinglish (spelling) | GROUP BY HINGLISH | select wali common galtee | 1:46–2:09 |
| hi4 | Roman Hinglish (spelling) | GROUP BY HINGLISH | har customer ne kitne paise kharch kiye | 0:01–0:25 |
| hi5 | Roman Hinglish → English | Recursion | recursion ka base case kya hai | 0:00–0:44 |
| dv1 | Devanagari | GROUP BY HINGLISH | कॉमन गलती | 1:46–2:09 |
| dv2 | Devanagari → English | long-algo | पीक फाइंडिंग का स्ट्रेट फॉरवर्ड एल्गोरिदम | 22:02–24:33 |
| va1 | Half-English | long-algo | large inputs pe efficiency kyun zaroori hai | 2:52–5:55 |
| va2 | Vague | long-algo | course ke modules kaun se hain | 8:06–14:49 |
| va3 | Vague | Recursion | stack overflow wala part | 0:44–1:39 |
| cc1 | **Screen only** (never spoken) | CODECLIP | memo_cache | 4:48–5:02 |
| cc2 | English | CODECLIP | fibonacci recursive function | 2:15–3:34 |
| neg1 | **Negative** | long-algo | binary search tree deletion | — (should find nothing strong) |

### Retrieval (17 positive queries; one query = 0.06 Hit@3)
| Method | MiniLM-L12 Hit@3 | MiniLM MRR | **e5-small Hit@3** | e5 MRR |
|---|---|---|---|---|
| keyword (Orama BM25) | 0.65 | 0.51 | 0.65 | 0.51 |
| keyword + phonetic key | 0.71 | 0.69 | 0.71 | 0.69 |
| vector | 0.65 | 0.63 | **0.94** | 0.78 |
| Orama hybrid (0.5/0.5) | 0.76 | 0.74 | 0.65 | 0.58 |
| Orama hybrid + phonetic | 0.82 | 0.82 | 0.82 | 0.71 |
| RRF(vector, keyword + phonetic) | 0.88 | 0.79 | **0.94** | 0.78 |
| vector → cross-encoder rerank of top 10 | 0.82 | 0.84 | **1.00** | **0.90** |

Recall@10: 0.88 (keyword) to 1.00 (e5 vector, both hybrids). WASM q8 gives the same ranking within one query (e5 vector 0.88, MiniLM hybrid 0.82).

- **e5-small is the stronger embedding model**: alone it beats every MiniLM combination. It found the screen-only `memo_cache` (cc1) and the misheard "concourse" (en3). It needs the `query: ` / `passage: ` prefixes.
- **Orama's built-in hybrid hurts e5** (0.94 → 0.65): it divides each list by that query's own top score, so a weak keyword match on a common word ("2D", "function") counts as much as the best vector match. Rank fusion (RRF) doesn't have that problem.
- **The phonetic key helps keyword search** (0.65 → 0.71, MRR 0.51 → 0.69): it rescued dv1 (कॉमन गलती = "kam galt" = "common galti") and en1. It missed dv2 because English words spelled in Devanagari don't key like their English spelling ("straight" → `stragt` vs स्ट्रेट → `strat`; "algorithm" → `algaratm` vs `algaradam`). Phase 2: silent `gh`, `th`→`t`, final `m`/`dam` rules, and the ≥ 40 test pairs.
- **OCR search works:** cc1 (`memo_cache`, on screen only, never spoken) ranked #1 by keyword, every hybrid, and e5 vector. cc2 is missed by most methods: speech says "Fibonaki", and the factorial windows win on "recursive function".
- **Cost:** embedding 6–7 ms/window on WebGPU (≈ 2 s per lecture hour), 148 ms/window on WASM (≈ 43 s per lecture hour); query embedding 9–10 ms; Orama search 0.1–0.4 ms. Both models: 384 dims, fp16 235 MB / q8 118 MB; MiniLM Apache-2.0, e5-small MIT.
- **Reranker** `cross-encoder/mmarco-mMiniLMv2-L12-H384-v1` @ 1427fd6 (Apache-2.0, int8 ONNX 119 MB, WASM): +1 query (dv2) on e5, but **1.4–1.9 s per query** on WASM for 10 pairs. Too slow for search-as-you-type; possible as an opt-in step on GPU.

### Negative query (neg1 "binary search tree deletion")
Cut-off rule fixed **before** looking at the result: keyword = zero hits; vector/hybrid = the top window's raw cosine is below the lowest top-1 cosine of any positive query that method got right (hybrid scores can't be used: Orama rescales them so #1 is always ~1).

| Method | Returns nothing? |
|---|---|
| keyword / keyword + phonetic | ❌ 22 / 75 windows match |
| vector, hybrid, hybrid + phonetic (both models) | ❌ top cosine above the cut-off (MiniLM 0.50 vs 0.14; e5 0.84 vs 0.82) |

**0 of 10 method/model pairs returned nothing.** It's a harder negative than it looked: the lecture says "binary search trees" 3 times and "binary trees" twice (course overview, ~5:37–6:12 and 10:12), and every method's top hits are exactly those mentions. "Deletion" is never said. A post-hoc check (how far the best window stands out of the lecture's own cosine spread, as z) doesn't separate it either: neg z 3.5, positives 1.3–4.0. e5 cosines are compressed (0.79–0.92), so absolute cosine cut-offs are fragile for e5.
**Implication:** "nothing matches" can't come from one similarity score. A better signal for Phase 2 is query-term coverage: here the top window covers "binary search tree" but nothing covers "deletion", so the right answer is "only mentioned: binary search trees at 5:56", not "nothing".

### Moments and depth labels (Step 5): not separating reliably
Claude's labels from the transcript: GROUP BY "aggregate function" (EXPLAINED 0:29–0:53, EXAMPLE 0:56–1:21, MENTIONED 2:14–2:28); long-algo "divide and conquer" (2 MENTIONED, 4 EXPLAINED spans). Prototype `findMoments` on min-max normalised vector scores:
- **GROUP BY (3 min clip):** everything merges into one span (20 s merge gap vs 25 s windows), so depth order can't be checked on a clip this short.
- **long-algo, MiniLM:** the 4 EXPLAINED spans rank above the MENTIONED one ✅, but spans balloon to 5–9 min and the top span (15:50–24:22) is the straightforward algorithm, not divide and conquer.
- **long-algo, e5:** the core 1D explanation (27:42–30:37) is labelled MENTIONED (coverage 0.38 < 0.5) and ranks 4th; the top moment (21:15–22:17) is off-topic.
- `teachPerMin` doesn't separate: the highest value (6.5) is on a MENTIONED Q&A span, because `?`, "how" and "why" count as teaching cues in a Q&A-heavy lecture.

### Picked (approved by Krishna 2026-12-14)
- **e5-small on every device**, `query: ` / `passage: ` prefixes applied in one place.
- **RRF (k = 60)** of keyword + phonetic BM25 and e5 vector rankings, not Orama's hybrid mode.
- **No reranker in V1.**
- **Depth labels:** improved method in Phase 2, re-checked on the Phase 3 labelled set; if it still doesn't separate, the measurable fallback (SHOWN = screen/picture only; MENTIONED = brief, low query-word coverage; EXPLAINED = long, high coverage, sustained score). Query-word coverage also drives "only mentioned". Phase 2 also tests GPU fp16 vectors against CPU q8 queries. Details: `docs/plans/v1-plan.md` Phase 2, DECISIONS 2026-12-14.

## Spike E — subject words (2026-12-14)

**Prompting:** not available. Transformers.js 4.3.2 declares Whisper's `prompt_ids` but the generate code has it commented out (checked in the installed `transformers.web.js`). So known terms are fixed after transcription (`postCorrect`), with every change kept for undo.

**Test:** SQL terms `GROUP BY, HAVING, COUNT, SUM, AVG, aggregate, SELECT, WHERE` on both GROUP BY clips, for both tiers (Apex; Swift on GPU and WASM). Reference counts were labelled by Claude from turbo, Swift and Apex side by side (25 term occurrences in English, 24 in Hinglish; AVG is never said, the speaker says "average"). False-change check: the same terms on long-algo (6661 words, no SQL), where every change is wrong. Medical terms: not tested (no clip).

| Rule | Right fixes (6 SQL transcripts) | Wrong changes (SQL clips) | Wrong changes (long-algo) |
|---|---|---|---|
| Plan rule: phonetic key within 1 edit, terms ≥ 4 letters | 7 | **52** ("what"/"here"/"har" → WHERE, "want"/"into"/"karta"/"ginti" → COUNT) | **125** |
| **Picked: multi-word terms within 1 edit; single words only on an exact key match and only if used < 3× in the transcript** | **6** (every "group buy" → GROUP BY) | **0** | **0** |
| Picked + rare single words (1×) within 1 edit | 7 (adds "wear" → WHERE) | 7 | 5 ("giving"/"hashing" → HAVING) |
| Multi-word terms only | 6 | 0 | 0 |

Term recall (share of spoken terms written correctly), raw → after the picked rule:

| Clip | Apex | Swift GPU | Swift WASM |
|---|---|---|---|
| GROUP BY (EN) | 0.68 → 0.76 | 0.88 → 0.88 | 0.80 → 0.80 |
| GROUP BY HINGLISH | 0.67 → 0.75 | 0.79 → 0.83 | 0.75 → 0.79 |

- **The phonetic key is too loose to rewrite text.** It is built for search recall (every vowel run → "a"), so one edit away covers many everyday English and Hindi words. Rewriting needs a much stricter match than searching.
- **The biggest remaining miss is SUM heard as "some" (14 times across the 6 transcripts).** It stays blocked by the 3-letter rule: long-algo alone says "some" 11 times. Search doesn't need the rewrite: "some" and "sum" share the phonetic key, so a search for SUM already finds those moments. For the transcript text, the user's "Fix a word" (feature 13) covers it.
- Apex (accurate tier) writes SQL terms worse than Swift here (0.68 vs 0.88 on English): it hears "group buy" and drops one "group by" sentence.
- Bug fixed while testing: trailing punctuation ("having.") counted as a change; it's now compared without punctuation.

**Picked:** the strict rule above (prototype in `apps/web/app/lab/search/subject.ts`, 7 unit tests; Phase 2 ports it test-first).

### Medical terms (2026-12-15, MIT 9.04 lecture 1, CC BY-NC-SA)
Terms: retina, photoreceptor, cone, rod, fovea, optic nerve, LGN, thalamus, cortex, ganglion cell (rod and LGN are under 4 letters, so the rule never applies them). Same three configs as the SQL test, Silero VAD, all runs NVIDIA with no sample gaps. Reference counts come from the human `.srt` this time (plurals count), and a change counts as right only if the `.srt` has that term within ±3 s.

- **First 10 minutes (0–10:00): no term is spoken** (the course introduction; the first one, "retina", comes at 10:06). WER Apex 0.123, Swift GPU 0.129, Swift WASM 0.133. 0 changes in all three. So that slice only shows the rule doesn't fire on unrelated speech.
- So the same three configs also ran on **10:00–20:00**, which holds 16 of the lecture's 27 term mentions:

| Config | WER | term recall raw → after rule | right fixes | wrong changes |
|---|---|---|---|---|
| Apex | 0.150 | **0.13 → 0.19** | 1 ("few" → fovea) | 1 ("few" → fovea) + 1 plural flattened ("ganglion cells" → "ganglion cell") |
| Swift GPU | 0.158 | 0.56 → 0.63 | 1 | 1 |
| Swift WASM | 0.167 | 0.50 → 0.56 | 1 | 1 |
| long-algo (no medical content) | — | — | — | 1 ("few" → fovea) |

- **Apex writes English science words in a Hindi-flavoured spelling:** "ratna" (retina, every time), "core tax" (cortex), "photo receptor", "latojumcloid" (lateral geniculate). Swift writes "retina" correctly 7/7. Post-correction can't fix Apex here: "ratna" is used ≥ 3 times (the speaker's-own-word guard), and "core tax" / "photo receptor" are two words for a one-word term.
- **The strict rule isn't zero-error outside SQL.** "few" and "fovea" share the phonetic key `fav`, and "few" is rare in a transcript, so the < 3× guard doesn't stop it. The same pair also gives the one right fix (the speaker said "fovea", Whisper wrote "few").
- **Proposed for the Phase 2 port (Krishna to decide):** (1) a heard word must also be ≥ 4 letters (removes every wrong "few" change here and in long-algo, loses the one right one); (2) a plural of the term counts as already correct (no "cells" → "cell"); (3) let a one-word term also match two heard words ("photo receptor", "core tax") within 1 edit, then measure wrong changes again on SQL + long-algo.
- **For search:** recall here is about the transcript text. Whether "retina" still finds Apex's "ratna" (different phonetic keys: `ratan` vs `ratn`) is a vector-search question for the Phase 3 eval set; add one English-science query there. Subject words help search through the phonetic key; post-correction only rewrites what it can rewrite safely, and keeps every change for undo.

### Phase 2 re-measure of the ported rule (2026-12-16)
`npm run core:remeasure` (local only; reads `evals/private/spikes/`, prints counts to the console). The `packages/core` `postCorrect` (strict rule + heard word ≥ 4 letters) on the latest Apex, Swift GPU and Swift WASM run of each clip. Same term lists as above.

| Corpus | Right fixes | Wrong changes | Plural variant: wrong | Two-word variant: extra matches |
|---|---|---|---|---|
| GROUP BY (EN), 3 runs | 3 (Apex: "group buy" → GROUP BY ×3) | 0 | 0 | 6 each ("want to" → COUNT, "we are" → WHERE) |
| GROUP BY HINGLISH, 3 runs | 5 ("group buy" → GROUP BY: Apex 3, Swift GPU 1, WASM 1) | 0 | 0 | 6–7 each ("kaun si" → COUNT, "hai aur" → WHERE) |
| long-algo × SQL terms, 3 runs | — | **0** (was 0) | 0 | 14–16 each |
| long-algo × medical terms, 3 runs | — | **0** (was 1, "few" → fovea) | 0 | 16–18 each |
| MIT 9.04, 0–10 min, 3 runs | 0 (no term spoken) | 0 | 0 | 19–23 each |
| MIT 9.04, 10–20 min, 3 runs | 0 (the one "few" → fovea fix is lost, as expected) | 1 (Apex: "ganglion cells" → "ganglion cell") | **0** | 29–34 each (right ones: "core/court tax" → cortex ×4, "photo receptors"; the rest wrong: "have a" → fovea, "can see" → cone) |

- **The ≥ 4-letter rule works:** every "few" → fovea change is gone and nothing new appears. Over 15 transcripts the rule makes 9 changes: 8 right, 1 wrong (the flattened plural).
- **Plural variant:** removes the only remaining wrong change at no cost. Off for now (as planned); recommended on, Krishna to decide.
- **Two-word variant:** stays off. A one-word term within 1 edit of two joined words matches everyday pairs everywhere (6–34 per 10-minute transcript); the 5 right ones don't pay for that. Apex's "core tax" / "ratna" stay a search problem (vectors, Phase 3), not a rewrite one.


---

# Extension spikes — Phase X (2026-12-19)

> Lab build of `apps/extension` (WXT, MV3) loaded unpacked into the lab Chrome 158 profile, logged out of YouTube. Raw JSON in `evals/private/spikes/extension/` (gitignored, includes caption text). Plan: `docs/plans/phase-x.md`. GPU adapter logged at the start of every run: `nvidia` / `blackwell`.

## X1 — captions on real YouTube lectures (automated half, 27 lectures)

**YouTube bot wall (stop condition, decision 2026-12-19):** in the automated, logged-out lab Chrome the player's own caption request (`timedtext`, `fmt=json3`, with its `pot` token) returns **HTTP 200 with an empty body** on every lecture, even on a second ask, and CC shows nothing. A plain request to the same URL (E1) is also 200 / 0 bytes. No workaround was attempted. The transcript panel is unaffected. Krishna's manual half (10 lectures, his own Chrome, the "Run X1" button) measures the player path where YouTube treats the browser as a person.

- **Panel method: 24 / 27**. The 3 failures are the 3 lectures with no captions at all (#10, #21, #22), where "no Show transcript button" is the right answer. Listen mode covers them.
- **Time to text (panel):** 2.3–7.5 s, longest on 3 h lectures (scrolls the whole list).
- **Track choice** (player path, from the default *audio* track): right on all 24 lectures with captions. Fixed during the run: `defaultCaptionTrackIndex` can point at a dub, so the spoken language now comes from `audioTracks[defaultAudioTrackIndex].audioTrackId` (`spokenLang`, 3 unit tests).
- **Panel language = YouTube's choice, not ours:** on #6 (Hindi audio, manual English track) the panel showed the English track (Devanagari 0 %). The player path picks the spoken-language track; the panel can't. Spot-check list for Krishna: #4, #5, #6, #7, #13.
- **SPA navigation (6 videos in one tab, no reload):** 6 / 6 right after two fixes. Before them, rows from earlier videos' hidden panels mixed in (169 + 118 = 287 rows), and the next video's rows appeared before their text. Now rows are scoped to the expanded panel, the reader waits for text and for `ytd-watch-flexy[video-id]`, and it retries a stale read by closing and reopening. No wrong-video reads, and 0 late responses for another video.
- **Auto-translate** (`tlang`): not measurable behind the bot wall (no response). Moved to the manual half.
- **Ads:** the player path waits for ads to finish (`adWaitMs` up to 58 s on #2). Two first-pass runs timed out at 180 s with an ad stuck in a background tab. Both re-ran fine.

| # | video | method | ok | time to text | cues | cues/min | track | right track? | Devanagari % | chapters | error |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `yE6tIle64tU` | lab player | ❌ |  |  |  | manual:hi | yes |  | 31 | only empty timedtext responses |
| 1 | `yE6tIle64tU` | lab panel | ✅ | 4.1 s | 1781 | 7.5 |  |  | 0 | 31 |  |
| 2 | `qHJjMvHLJdg` | lab player | ❌ |  |  |  | asr:hi | yes |  | 23 | only empty timedtext responses |
| 2 | `qHJjMvHLJdg` | lab panel | ✅ | 3.8 s | 464 | 7.7 |  |  | 99 | 23 |  |
| 3 | `hlGoQC332VM` | lab player | ❌ |  |  |  | asr:hi | yes |  | 39 | only empty timedtext responses |
| 3 | `hlGoQC332VM` | lab panel | ✅ | 7.5 s | 1467 | 7.5 |  |  | 100 | 39 |  |
| 4 | `81ymPYEtFOw` | lab player | ❌ |  |  |  | asr:hi | yes |  | 6 | only empty timedtext responses |
| 4 | `81ymPYEtFOw` | lab panel | ✅ | 3.0 s | 207 | 7.5 |  |  | 99 | 6 |  |
| 5 | `GToyQTGDOS4` | lab player | ❌ |  |  |  | asr:hi | yes |  | 16 | only empty timedtext responses |
| 5 | `GToyQTGDOS4` | lab panel | ✅ | 4.5 s | 649 | 7.5 |  |  | 99 | 16 |  |
| 6 | `EGEwkad_llA` | lab player | ❌ |  |  |  | asr:hi | yes |  | 1 | only empty timedtext responses |
| 6 | `EGEwkad_llA` | lab panel | ✅ | 2.3 s | 110 | 9.8 |  |  | 0 | 1 |  |
| 7 | `NlgZy30Dv9A` | lab player | ❌ |  |  |  | manual:en | yes |  | 1 | only empty timedtext responses |
| 7 | `NlgZy30Dv9A` | lab panel | ✅ | 2.6 s | 77 | 9.1 |  |  | 0 | 1 |  |
| 8 | `ynTCUngbFHA` | lab player | ❌ |  |  |  | asr:hi | yes |  | 9 | only empty timedtext responses |
| 8 | `ynTCUngbFHA` | lab panel | ✅ | 3.4 s | 257 | 7.5 |  |  | 99 | 9 |  |
| 9 | `prx1psByp7U` | lab player | ❌ |  |  |  | asr:en | yes |  | 7 | only empty timedtext responses |
| 9 | `prx1psByp7U` | lab panel | ✅ | 2.4 s | 169 | 7.4 |  |  | 0 | 7 |  |
| 10 | `XaXsJJh-Q5Y` | lab player | ❌ |  |  |  |  |  |  | 1 | E_YT_NO_CAPTIONS |
| 10 | `XaXsJJh-Q5Y` | lab panel | ❌ |  |  |  |  |  |  | 1 | no "Show transcript" button |
| 11 | `zXhWPrMLXGo` | lab player | ❌ |  |  |  | asr:hi | yes |  | 1 | only empty timedtext responses |
| 11 | `zXhWPrMLXGo` | lab panel | ✅ | 2.4 s | 118 | 7.1 |  |  | 99 | 1 |  |
| 12 | `yVdKa8dnKiE` | lab player | ❌ |  |  |  | asr:en | yes |  | 6 | only empty timedtext responses |
| 12 | `yVdKa8dnKiE` | lab panel | ✅ | 3.2 s | 170 | 7.5 |  |  | 0 | 6 |  |
| 13 | `eAN5rFF53dA` | lab player | ❌ |  |  |  | asr:en | yes |  | 9 | only empty timedtext responses |
| 13 | `eAN5rFF53dA` | lab panel | ✅ | 3.8 s | 391 | 7.5 |  |  | 0 | 9 |  |
| 14 | `zWg7U0OEAoE` | lab player | ❌ |  |  |  | manual:en | yes |  | 1 | only empty timedtext responses |
| 14 | `zWg7U0OEAoE` | lab panel | ✅ | 3.7 s | 341 | 6.4 |  |  | 0 | 1 |  |
| 15 | `O9Tjcc0Dm-E` | lab player | ❌ |  |  |  | asr:hi | yes |  | 1 | only empty timedtext responses |
| 15 | `O9Tjcc0Dm-E` | lab panel | ✅ | 2.5 s | 59 | 6.9 |  |  | 100 | 1 |  |
| 16 | `HtSuA80QTyo` | lab player | ❌ |  |  |  | manual:en | yes |  | 9 | only empty timedtext responses |
| 16 | `HtSuA80QTyo` | lab panel | ✅ | 3.7 s | 426 | 8 |  |  | 0 | 9 |  |
| 17 | `CHhwJjR0mZA` | lab player | ❌ |  |  |  | manual:en | yes |  | 12 | only empty timedtext responses |
| 17 | `CHhwJjR0mZA` | lab panel | ✅ | 3.9 s | 416 | 8.3 |  |  | 0 | 12 |  |
| 18 | `zg9ih6SVACc` | lab player | ❌ |  |  |  | manual:en | yes |  | 26 | only empty timedtext responses |
| 18 | `zg9ih6SVACc` | lab panel | ✅ | 2.8 s | 1425 | 7.9 |  |  | 0 | 26 |  |
| 19 | `h5Gc1n8ZuU8` | lab player | ❌ |  |  |  | manual:en | yes |  | 15 | only empty timedtext responses |
| 19 | `h5Gc1n8ZuU8` | lab panel | ✅ | 6.4 s | 1326 | 9.1 |  |  | 0 | 15 |  |
| 20 | `1HuD2ryeOLg` | lab player | ❌ |  |  |  | manual:en | yes |  | 14 | only empty timedtext responses |
| 20 | `1HuD2ryeOLg` | lab panel | ✅ | 3.8 s | 468 | 8.4 |  |  | 0 | 14 |  |
| 21 | `3kuTzqEPQ18` | lab player | ❌ |  |  |  |  |  |  | 1 | E_YT_NO_CAPTIONS |
| 21 | `3kuTzqEPQ18` | lab panel | ❌ |  |  |  |  |  |  | 1 | no "Show transcript" button |
| 22 | `8THKAHMMwY8` | lab player | ❌ |  |  |  |  |  |  | 1 | E_YT_NO_CAPTIONS |
| 22 | `8THKAHMMwY8` | lab panel | ❌ |  |  |  |  |  |  | 1 | no "Show transcript" button |
| 23 | `klwW5v4QTJo` | lab player | ❌ |  |  |  | asr:hi | yes |  | 1 | only empty timedtext responses |
| 23 | `klwW5v4QTJo` | lab panel | ✅ | 6.7 s | 868 | 7.9 |  |  | 100 | 1 |  |
| 24 | `QpcACa39YtA` | lab player | ❌ |  |  |  | manual:en | yes |  | 1 | only empty timedtext responses |
| 24 | `QpcACa39YtA` | lab panel | ✅ | 3.0 s | 79 | 8.9 |  |  | 0 | 1 |  |
| 25 | `hA-4Sk4WlaQ` | lab player | ❌ |  |  |  | asr:hi | yes |  | 1 | only empty timedtext responses |
| 25 | `hA-4Sk4WlaQ` | lab panel | ✅ | 2.8 s | 142 | 7.5 |  |  | 99 | 1 |  |
| 26 | `1MLUQPS_71A` | lab player | ❌ |  |  |  | asr:en | yes |  | 16 | only empty timedtext responses |
| 26 | `1MLUQPS_71A` | lab panel | ✅ | 4.6 s | 1170 | 7.5 |  |  | 0 | 16 |  |
| 27 | `xamYVlNF5Zo` | lab player | ❌ |  |  |  | manual:en | yes |  | 4 | only empty timedtext responses |
| 27 | `xamYVlNF5Zo` | lab panel | ✅ | 2.7 s | 191 | 8 |  |  | 0 | 4 |  |

| Success rate | ok / runs |
|---|---|
| lab player | 0 / 27 |
| lab panel | 24 / 27 |

(3 lectures have no captions at all: both methods are expected to fail there; Listen mode covers them.)

| SPA step | arrived | ms | ok | cues | wrong video |
|---|---|---|---|---|---|
| `prx1psByp7U` | yes | 0 | ✅ | 169 | no |
| `XaXsJJh-Q5Y` | yes | 25 | ❌ |  | no |
| `zXhWPrMLXGo` | yes | 3 | ✅ | 118 | no |
| `yVdKa8dnKiE` | yes | 3 | ✅ | 170 | no |
| `EGEwkad_llA` | yes | 3 | ✅ | 110 | no |
| `NlgZy30Dv9A` | yes | 3 | ✅ | 77 | no |

Late responses for another video dropped by the hook: 0.

| E1 (plain request to the caption URL) | status | body bytes |
|---|---|---|
| `HtSuA80QTyo` | 200 | 0 |
| `yE6tIle64tU` | 200 | 0 |
| `zWg7U0OEAoE` | 200 | 0 |

| Auto-translate | asked | response tagged as translation | track choice unchanged |
|---|---|---|---|
| `HtSuA80QTyo` | hi | no response |  |
| `QpcACa39YtA` | hi | no response |  |

## X3 — moments in the panel, seek, dots on the progress bar (Done-when 2)

Captions from the transcript panel → `packages/core` search (BM25 + phonetic, no embeddings in this spike) → the moment list in the lab side panel → click → `seekTo` in YouTube's player. Dots are drawn in a Shadow DOM root anchored to `.ytp-progress-bar`.

| lecture | cues | index | query | search | moments | top 3 (jump, label) | seeks landed |
|---|---|---|---|---|---|---|---|
| #14 `zWg7U0OEAoE` (English, 53 min) | 341 | 65 ms | time complexity / linked list / array insertion | 26–53 ms | 12 / 3 / 9 | 20:15, 45:48, 38:00 (MENTIONED) | 3 / 3 exact |
| #1 `yE6tIle64tU` (Hinglish, 3 h 58 min) | 1781 | 393 ms | primary key kya hota hai / join kaise lagate hain / group by | 157–188 ms | 14 / 9 / 2 | 2:02:21 EXAMPLE, 2:00:32 EXPLAINED, 41:04 | 3 / 3 exact |
| #19 `h5Gc1n8ZuU8` (English, 2 h 25 min) | 1326 | 239 ms | array memory / segmentation fault / string | 88–125 ms | 13 / 6 / 11 | 2:08:20, 1:12:41, 1:15:47 (MENTIONED) | 3 / 3 exact |

- **Click → seek: the player accepted the position 9 / 9 times; playing on from there is NOT shown (corrected 2026-12-20).** The check read the player's position 0.8 s after the seek, not whether the lecture then played. A re-check on #14 found it does not play on in the lab Chrome, and neither does YouTube's own "3" key with our extension off (see "YouTube stops playback" below). To be confirmed in Krishna's own Chrome. The first #14 run seeked during a pre-roll ad, and YouTube ignores seeks during ads. The real extension must queue a seek until the ad ends (`cs:ad-wait`, which also clicks "Skip ad" when it appears).
- **Dots:** maximum error **0 px** in all 6 views on all 3 lectures (normal, theater, fullscreen, hover, window resized to 900×700, restored). After SPA navigation to another video the dots are removed (no stale dots).
- **Our cost on YouTube's page:** 1–2 ms of main-thread time for placing dots. YouTube's own long tasks over the run: 11–12, max 371 ms (theirs, not ours). Dropped frames 0–17 of 47–214.
- **Search quality is not judged here** (that's Phase 15's evals). `missingWords` shows words not in the lecture (e.g. "segmentation fault" in #19), which the panel can show as "not said in this video".

## X2 — models in the offscreen document, panel closed, isolation (2026-12-20)

Clip `GROUP BY.mp4` (2:53), a fresh Chrome per run, 24 logical cores, Windows "Silent" power mode throughout. Swift ONNX port @`5f3742e`, e5 @`761b726`. RTF = transcribe time ÷ audio length. **All numbers are from cached models**; runs that also downloaded are listed separately because their timings are not comparable.

| model | device | build | offscreen | panel | threads | load from cache |
|---|---|---|---|---|---|---|
| Swift fp32 | WebGPU | normal | RTF **0.060** | 0.049, 0.061 | – | 3.6–4.7 s |
| Swift fp32 | WebGPU | isolated | RTF **0.051** | – | – | 3.3 s |
| Swift q8 | WASM | normal | RTF 0.146, 0.159, 0.169, *0.610* | 0.143, 0.145, 0.150, 0.163, *0.468* | 1 | 2.1–3.7 s |
| Swift q8 | WASM | isolated | RTF **0.086, 0.089, 0.090** | 0.090 | 4 | 2.3–2.7 s |
| e5 fp16 | WebGPU | normal | 121 ms/text | 120 ms/text | – | 2.6–2.8 s |
| e5 q8 | WASM | normal | 7.6 ms/text | 8.6 ms/text | – | 2.2 s |
| e5 q8 | WASM | isolated | 5.4 ms/text | – | – | 2.6 s |

- **The offscreen document is not slower than the panel** (yesterday's open question). The two slow offscreen runs of 2026-12-19 (WebGPU 0.229, WASM 0.900) were the runs that also downloaded the model. From the cache, WebGPU is level on both sides.
- **Single-thread WASM sometimes runs 3–4× slower** (the italic runs: one offscreen, one panel, out of 9 cached runs). It happens in both contexts, with one core fully busy each time. Likely cause, **not proven**: Windows putting the one thread on a slow efficiency core. None of the 4 isolated runs did it, but 4 runs are too few to promise that.
- **e5 was timed on two short texts per run** (first inference, including WebGPU shader compilation), so these are not batch speeds. Phase 3 measures indexing a real lecture.
- **Panel closed (`x2-close`):** 50 min of `long-algo.mp4` in 100 segments, Swift WebGPU. The plan's 10 minutes of audio would have finished before the panel closed at 60 s. With every extension page closed for 60 s, the offscreen document went on from segment 40 to 86 (47 segments, longest pause 6.1 s). The reopened page read the progress and the finished result. Total 122.6 s (RTF 0.041). In the lab the "panel" is the panel page in a tab; the real side panel is in Krishna's manual checks.
- **Isolation (`cross_origin_embedder_policy: require-corp` + `cross_origin_opener_policy: same-origin` in the manifest) works:** `crossOriginIsolated` is true in the offscreen document and in the panel page, ORT uses 4 threads instead of 1, WASM is about 1.7× faster than a normal single-thread run (Phase 1's website test: 5.1× on a longer clip). A fresh profile downloaded e5 (135 MB) from `huggingface.co` and `us.aws.cdn.hf.co` without a CORP/CORS problem, and the YouTube content script still read #14's transcript panel (341 cues, same as X1).
- **Downloads:** e5 fp16 235 MB in 7.1 min and q8 118 MB in 5.9 min (Swift fp32 291 MB took 63 min on 2026-12-19): the connection, not Kinora, sets the first-run wait.
- **Cached loads still contacted Hugging Face:** Transformers.js sent 1-byte size checks (3 for e5, 6 for Swift) on every load. Explained and fixed in X6; the load times above include those checks.

**Proposed (final row in DECISIONS with Task 12):** models run in the offscreen document; ship the extension isolated.

**Superseded 2026-12-21:** the isolated build **cannot start Listen mode**: `getUserMedia` for the tab stream fails in the offscreen document with "Error starting tab capture" (Turbo row 25 and a 1-minute repro, 2 of 2; every Listen run on the normal build worked the same day). Why Chrome refuses it was not looked into. New proposal: **no isolation in the extension**; see X4 below.

## X6 — storage and cache in the extension origin (2026-12-20)

**Model cache**

- **Chrome closed and reopened, same profile:** 0 model bytes downloaded again (every X2 run is a fresh Chrome).
- **Found: a fully cached model did not load with Hugging Face unreachable** ("Failed to fetch"). Cause, confirmed in the source: Transformers.js 4.3.2 size-checks files before loading (`get_file_metadata(model, file)`) **without passing our pinned revision**. It looks for the `main` copy, misses the pinned one in the cache, and asks the network. A first guess (missing optional files) was wrong and was removed.
- **Fix (lab `ort-env.ts`, must move to `packages/ml` in Phase 3; the website needs it too):** the `env.fetch` wrapper answers a size check from our own cached copy of the file, at any revision.

| cached model, offscreen | before the fix, offline | after, offline | after, online | requests after |
|---|---|---|---|---|
| Swift fp32 WebGPU | ❌ | ✅ load 1.3 s, RTF 0.052 | load 1.5 s (was 3.6–4.7 s) | 0 |
| Swift q8 WASM | not run | ✅ load 0.9 s, RTF 0.163 | – | 0 |
| e5 fp16 WebGPU | ❌ | ✅ load 1.5 s | – | 0 |
| e5 q8 WASM | ❌ | ✅ load 1.1 s | load 1.1 s (was 2.2 s) | 0 |

"Offline" = `--offline`: Chrome can't resolve `huggingface.co` or `*.hf.co`, in any page or worker. YouTube itself was not cut off.

**Saved lecture (Dexie, keyed by the YouTube video id; keyword + phonetic index, no embeddings yet)**

| lecture | cues | build index | save | snapshot | reopen → first result |
|---|---|---|---|---|---|
| #1 `yE6tIle64tU` (3 h 58 min) | 1781 | 405–412 ms | 96–107 ms | 8.9 MB | **319–326 ms** |
| #19 `h5Gc1n8ZuU8` (2 h 25 min) | 1326 | 254–259 ms | 51–53 ms | 5.8 MB | **179–219 ms** |

Phase 1's website figure (45 ms) was for 60 minutes of synthetic data, so it is not a like-for-like comparison. For #1, reopening saves only about 80 ms against rebuilding from saved cues; it will matter more once the snapshot holds embeddings, which are slow to recompute.

**Quota**

| build | quota Chrome reports | used | `persist()` |
|---|---|---|---|
| normal | 10,978 MB | 738 MB | false |
| with `unlimitedStorage` | 264,717 MB (the free disk) | 738 MB | false |

- 10 GB would hold the models (~0.5–1.2 GB) and a large library, so the quota alone does not force the permission. **Eviction does:** `persist()` is refused, so Chrome may delete models and saved lectures when the disk is low. Chrome's docs say `unlimitedStorage` exempts an extension from quota and eviction; `persist()` still answers false with it, so the code can't use that answer as proof.

**Proposed (final row in DECISIONS with Task 12):** request `unlimitedStorage`.

## YouTube stops playback in the automated lab Chrome (2026-12-20, stop condition)

| run (logged-out lab Chrome driven by Playwright) | extension | played until | then |
|---|---|---|---|
| #14, plain playback, no seek, no capture | on, idle | 48 s | "Something went wrong. Refresh or try again later." |
| #19, plain playback, no seek, no capture | on, idle | 43 s | same error |
| #14 in Listen mode | capturing | 45–50 s | same error |
| #14, seek to 20:15 through the player API | on | 5 s, then the seek | no data, back to 0:00, paused |
| #14, YouTube's own "3" key | **off** | 5 s, then the key | same error |

- Kinora is not the cause of the seek failure (it also happens with the extension off). Plain playback was not repeated with the extension off.
- The player's video requests came back as HTTP 200/204, and `playabilityStatus` was OK in the one run where it was read. YouTube treating this Chrome as automated is the likely reason (X1 hit the same kind of wall with captions), **not proven**.
- **No workaround attempted.** Automated YouTube runs longer than ~40 s, or with a seek, are not possible. That blocks the planned automated X4 and X5 runs (Task 10) until Krishna picks another way.

## X4 — Listen mode, smoke run (2026-12-20, partial)

#14 from 0:00, 1×, Swift WebGPU, one minute, two runs with the same result:

- **Works:** tab audio reaches the offscreen document and is transcribed: 50.6 s of audio in 3 pieces, RTF 0.021–0.023, each piece ready about 4.2 s after it was heard. The tab was audible in every 5 s stretch of playback.
- **Not shown:** text quality (the first 36 s are opening titles: one word per piece), and whether the sound continues after Listen stops (YouTube had already stopped the video). Both need a longer run.
- **Capture needs a user gesture on the extension:** without Chrome's test flags, `tabCapture.getMediaStreamId` fails with "Extension has not been invoked for the current page (see activeTab permission)", even with `tabCapture` granted. Listen mode has to start from the toolbar icon or the shortcut on that page, or ask the user to press it first. A button in the panel alone is not enough. Krishna's manual check covers the real flow.

## Manual session on real YouTube (Krishna's normal Chrome, signed out, 2026-12-21)

19 of 20 steps (`evals/private/spikes/extension/manual-session-2026-12-21T09-29-42-698Z.json`). The film step was skipped: the YouTube Movies storefront is not reachable from India, so **DRM is untested**.

| check | result |
|---|---|
| Toolbar icon and `Alt+Shift+K` open the panel; panel off on non-watch pages | ✅ |
| YouTube page loads as usual with the extension on | ✅ |
| Captions, player method (10 lectures) | **9 / 10**; the one failure is the no-caption lecture #10, which fails cleanly with `E_YT_NO_CAPTIONS`. Time to text 2.1–12.2 s |
| Captions, transcript panel (same 10) | **9 / 10** (same lecture: no "Show transcript" button). Time to text 2.1–3.9 s |
| Player vs panel cue counts | the player's json3 has 2.3–3.2× more cues (finer timing) on every lecture |
| Jump: click a moment → the video seeks and plays on | 3 / 3 |
| Listen, English (#14) | 6 pieces, sound on 100 % of the time and after stop; Krishna: "OK: some words wrong" |
| Listen, Hinglish (#1) | 6 pieces, sound on 100 %; Krishna: "Good: I could find what I need". First failed 4× with "Cannot capture a tab with an active stream" (bug below) |
| Screen reading at 4 qualities (#19 at 30:00, 30 s each, SigLIP off) | asked 360p → got 480p: readable 3 %; 480p: 0 %; 720p: 0 %; 1080p: **48 %**. 0 black, 0 tainted, 0 dropped frames at every quality |

- **Bug found and fixed (`1d57bb6`):** a Listen run whose panel page went away mid-run kept its capture, and Chrome refuses a second capture of the same tab. The background now stops our own leftover capture (`tabCapture.getCapturedTabs()`) before a new one. Phase 8: the offscreen document owns Listen and the panel re-attaches to a running one.
- **Capture needs the toolbar icon (or shortcut) on the page first;** the first English Listen failed with "not invoked" until Krishna clicked the icon. The session build had **no `activeTab`**, so the icon click alone allows capture.

## X4 — Listen mode, Turbo session (2026-12-21, local clips)

Krishna's own clips on the local watch page (option A), Swift ONNX port and Apex, from 1:00 (`long-algo.mp4`, MIT 6.006 lecture 1) or 0:00 (MIT 9.04 lecture 1). WER against each clip's `.srt` over the stretch heard. Windows Turbo mode, charger in.

| clip | model · device | rate | min | RTF | lag max / last (s) | audible | WER | dropped pieces | Chrome CPU | GPU util avg/max | GPU temp max | dropped video frames |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| long-algo | Swift WebGPU fp32 | 1× | 10 | 0.06 | 6 / 1 | 100 % | **0.13** | 0 | 1 % | 10 / 100 % | 47 °C | 4 / 18007 |
| long-algo | Swift WebGPU fp32 | 1.5× | 5 | 0.06 | 5 / 3 | 100 % | **0.16** | 0 | 1 % | 11 / 100 % | 47 °C | 6 / 13475 |
| long-algo | Swift WebGPU fp32 | 2× | 10 | 0.08 | 9 / 2 | 100 % | **0.30** | 0 | 1 % | 14 / 100 % | 48 °C | 81 / 35979 |
| long-algo | Swift WebGPU + frames (SigLIP WebGPU) | 1× | 6 | 0.05 | 5 / 1 | 100 % | 0.16 | 0 | 1 % | 11 / 100 % | 47 °C | 4 / 10804 |
| long-algo | Swift WebGPU, handling run | 1× | 7 | 0.05 | 5 / 5 | 100 % | 0.18 | 4 | 1 % | 10 / 100 % | 46 °C | 0 / 13919 |
| long-algo | Apex WebGPU q4f16 | 1× | 10 | 0.14 | 6 / 4 | 100 % | **0.13** | 0 | 1 % | 13 / 100 % | 62 °C | 25 / 18004 |
| long-algo | Apex WebGPU q4f16 | 2× | 10 | 0.20 | 7 / 5 | 100 % | **0.28** | 0 | 1 % | 17 / 100 % | 62 °C | 186 / 35981 |
| long-algo | Swift WASM q8 (1 thread) | 1× | 10 | 0.14 | 6 / 4 | 100 % | 0.15 | 0 | 1 % | 10 / 15 % | 45 °C | 0 / 18005 |
| long-algo | Swift WASM q8 (1 thread) | 2× | 5 | 0.17 | 7 / 5 | 100 % | 0.34 | 0 | 1 % | 15 / 25 % | 42 °C | 0 / 17978 |
| long-algo | Swift WASM q8, **isolated build** | 2× | 5 | – | – | – | – | – | – | – | – | **"Error starting tab capture"** (repro 2 / 2) |
| MIT 9.04 | Swift WebGPU fp32 | 1× | 5 | 0.05 | 4 / 2 | 100 % | 0.12 | 0 | 1 % | 9 / 100 % | 46 °C | 4 / 9003 |
| MIT 9.04 | Apex WebGPU q4f16 | 1× | 5 | 0.13 | 6 / 3 | 100 % | 0.12 | 0 | 1 % | 13 / 100 % | 64 °C | 17 / 9029 |

- **Every setting keeps pace, up to 2×,** including one-thread WASM (RTF 0.17 at 2×, target < 0.5). Text is ready 4–9 s after it is heard.
- **Accuracy falls at 2×:** WER roughly doubles (Swift 0.13 → 0.30, Apex 0.13 → 0.28, WASM 0.15 → 0.34). 1.5× costs little (Swift 0.13 → 0.16; Apex and WASM not run at 1.5×). One lecture and one speaker: a direction, not a promise.
- **Handling run** (seek back 60 s, pause 30 s, speed 1.5× mid-run): 4 pieces dropped around the seek and pause, as designed (heard text maps to video time; nothing duplicated). The script has no panel close; X2's panel-close run showed offscreen work going on with every extension page closed.
- **The laptop stays usable:** Chrome ~1 % of 24 cores, laptop CPU 3–13 %; GPU busy 9–17 % on average; GPU at most 64 °C (Apex). Dropped video frames ≤ 0.6 % (Apex at 2×; ≤ 0.2 % at 1×).
- **Done-when 3** (a video without captions becomes searchable through Listen; on a local clip instead of #21, option A), 2 min Swift WebGPU from 1:00: "peak finding" → one moment, jump 1:29.7, every query word found (said at ~1:30); "algorithms" → one moment, every word found; the control "binary search tree deletion" (never said) → the top window only, **query coverage 0**, so the real panel must show it as not found (Phase 2's coverage signal).

## X5 — frames, Turbo session + quality runs (2026-12-21, local clips)

| clip | source | frame size | every | SigLIP | frames seen / kept / black / tainted | OCR readable | OCR ms | SigLIP ms | dropped / total frames | other window > 50 ms frames | Chrome CPU | GPU util avg/max | GPU temp max |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| CODECLIP | canvas | 1198p (native) | 2 s | WebGPU | 120 / 1 / 0 / 0 | 46 % | 541 | 133 | 0 / 7202 | 10 / 39473 | 1 % | 10 / 15 % | 48 °C |
| GROUP BY | canvas | 1194p (native) | 2 s | WebGPU | 60 / 1 / 0 / 0 | 33 % | 329 | 128 | 0 / 3602 | 2 / 19780 | 1 % | 9 / 15 % | 43 °C |
| long-algo | canvas | 270p (native) | 2 s | WebGPU | 120 / 113 / 0 / 0 | 7 % | 64 | 68 | 0 / 7167 | 0 / 39461 | 1 % | 9 / 24 % | 43 °C |
| long-algo | tab capture | 1200p (the tab) | 2 s | WebGPU | 118 / 73 / 0 / – | 15 % | 595 | 113 | 2 / 7178 | 191 / 37022 | 2 % | 21 / 82 % | 46 °C |
| long-algo | canvas | 270p | 4 s | off | 60 / 57 / 0 / 0 | 10 % | 67 | – | 0 / 7168 | 0 / 39592 | 1 % | 10 / 13 % | 44 °C |

**Quality runs** (Krishna, 2026-12-21): the same clip and start, each changed frame resized to a set height before OCR (`scaleHeight`). This changes the size only; real YouTube low qualities are also blurrier from the lower bitrate.

| clip | 360p | 480p | 720p | 1080p | native | lines found per frame |
|---|---|---|---|---|---|---|
| CODECLIP (3 min each) | 10 % | 23 % | 0 % | **46 %** | 46 % (1198p) | 10–13 at every size |
| GROUP BY (1 min each) | 0 % | 0 % | 0 % | **67 %** | 33 % (1194p) | 1–3 |
| real YouTube #19 (manual session) | 3 % (got 480p) | 0 % | 0 % | **48 %** | – | 16–23 |

- **Below 1080p the text is found but not read:** Tesseract finds the same lines at every size, only its confidence drops under 70. The resized clips reproduce the manual session's pattern without any YouTube blur, so **the frame size is enough to explain it; the content is readable**.
- **Thin samples:** each quality-run row OCR'd one frame (CODECLIP sent 7 frames in 3 minutes, the offscreen document kept 1), so single cells are noisy: 720p at 0 % next to 480p at 23 % is one frame each. The pattern held on all three sources.
- **Canvas beats tab capture:** fewer dropped frames (0 vs 2), no lag in another window (≤ 10 vs 191 slow frames), lower GPU use (max 15–24 % vs 82 %). Capture sees the tab, not the video, so its frame size follows the window.
- **Usability:** Chrome ~1 % CPU, GPU ≤ 48 °C, no playback stalls at 1×.

**1080p availability of the 27 X1 lectures** (2026-12-21; formats YouTube lists in the page, video streams blocked, nothing played; `evals/private/spikes/extension/x5-qualities-*.json`):

| best quality offered | lectures |
|---|---|
| 2160p | 7 (#1, #5, #12, #13, #19, #20, #26) |
| 1440p | 1 (#8) |
| 1080p | 13 |
| **below 1080p** | **6**: 720p #6, #25 · 480p #11 · 360p #16, #24 · 240p #14 (NPTEL) |

**21 of 27 (78 %) can play at 1080p or higher.** The 6 that can't are older or non-CS uploads (#14 tops out at 240p).

## X7 — permissions and Web Store review (desk work, 2026-12-21)

| item | finding |
|---|---|
| Permissions the spikes actually needed | host `https://www.youtube.com/*`, `sidePanel`, `storage`, `offscreen`, optional `tabCapture`, plus `unlimitedStorage` (X6: Chrome may evict models and lectures otherwise). `commands` is a manifest key, not a permission. `system.cpu` is lab-only (load checks; never in a release build) |
| `activeTab` | **not needed:** the session build had none, and capture worked after the toolbar-icon click (that click is what "invoked" means) |
| `tabs`, `scripting`, `<all_urls>` | not needed: the content script is declared in the manifest; the YouTube host permission covers watch-tab URLs |
| `tabCapture` optional | ✅ requested only when Listen starts; the real prompt was seen in Krishna's session |
| No remote code | release build (15 files) scanned by `check-no-lab.mjs`: every `http(s)` URL in shipped code must be on a 2-entry list (Tesseract's built-in jsDelivr defaults, overridden by our local paths and blocked by the CSP); a planted `importScripts("https://…")` fails the build. **Phase 17 risk:** a reviewer may still flag those two strings; patching them out of the copied worker is an option then |
| CSP | `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'; connect-src 'self' https://huggingface.co https://*.hf.co` held for every spike |
| Single purpose | "Search inside YouTube lectures and jump to any moment." (SECURITY §10) |
| Privacy | no data leaves the device; the only requests are model files from Hugging Face. Draft answers in `CHROMEWEBSTORE.md` |
| YouTube Terms | captions read from what the player loads, Listen and frames only while the user watches, nothing stored as media. **Slides PDF would make a file of the video's frames**, which is media: see the verdicts |
| Phase 7 note | the lab injects the caption hook as a web-accessible script; a `world: "MAIN"` content script would need no web-accessible resource |

## Extension spikes — summary and proposed verdicts (2026-12-21, for Krishna)

| question | answer (numbers above) |
|---|---|
| Caption chain | player captions (9 / 10 in a real Chrome, picks the spoken-language track) → transcript panel (24 / 27 automated, 9 / 10 real; YouTube picks its language) → Listen mode |
| Where models run | the offscreen document (as fast as the panel, keeps working with the panel closed) |
| Cross-origin isolation in the extension | **no**: it breaks tab capture; WASM stays at RTF 0.14–0.17 instead of 0.086–0.090, still fast enough for 2× |
| Listen speed | works at the user's speed up to 2×; accuracy drops at 2× |
| Storage | `unlimitedStorage` |
| Features 5 / 6 / 8 on YouTube | **approved 2026-12-21:** picture search and Copy code only at ≥ 1080p (picture search re-measured at 720p in Phase 8); no Slides PDF and no screenshots on YouTube |
