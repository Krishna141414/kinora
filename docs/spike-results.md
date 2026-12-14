# Spike results — Phase 1

> Numbers from Krishna's laptop, raw JSON in `evals/private/spikes/` (gitignored). Plan: `docs/plans/phase-1.md`. Filled in task by task; the per-spike tables and the model registry are completed in Task 10.

**GPU adapter (every run):** vendor `nvidia`, architecture `blackwell` (RTX 5060 Laptop), `shader-f16` yes, maxBufferSize 2 GiB, 16 GB device memory, 24 threads. Chrome 158, separate lab profile.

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

Budget (DATABASE §7) is 15–30 MB per hour: ✅. Biggest part is frames (8.9 MB: 320 px WebP thumbs 4.5 KB avg, 1280 JPEG keyframes 51 KB). Reopen → first search result: **46 ms** (open 29 ms + Orama restore 15 ms). Orama `binary` persistence crashes on a lecture-sized index ("Too deep objects in depth 101"), so **use `json`** (11.2 MB, persist 26 ms, restore 12 ms). Re-run with Task 5's real counts.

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
