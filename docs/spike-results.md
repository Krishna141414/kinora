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

- **Proposed pick (Krishna to confirm in Task 10):** SigLIP-B16 fp16 on WebGPU. It is best on raw cosine (+5 hits out of 45 vs clip-b32) and on the bank margin, costs +11 ms/frame (≈ 3 s more per lecture hour at 240 frames) and +104 MB download.
- **WASM fallback:** clip-b32 q8 (153 MB, 141 ms/frame ≈ 34 s per lecture hour at 240 frames). SigLIP on WASM wasn't in the matrix.
- **Scoring:** the per-lecture z-score is worst for every model, so don't use it. Raw cosine and the bank margin are close, and the bank margin also gives a "nothing matches" cut-off, so use it.
- **Caveat:** 9 queries over 95 frames is a small sample (the gap is 5 hits). The Phase 17 eval set re-checks this with more picture queries. Both models are English-only on the text side, so Hinglish picture queries need the query translated or matched against the English description bank (Spike D follow-up).

## Spike A — transcription (in progress)

Rule (Krishna, 2026-12-14): a WASM (CPU) row slower than the CPU-fallback bar gets its short-clip numbers recorded, is marked **too slow for CPU fallback**, and its 10-minute long-algo row is skipped. WebGPU rows all run as planned.

### GROUP BY.mp4 (English, 2:53), warm cache
| Config | Device | Load | Transcribe | RTF | Whole path (decode + load + transcribe) | Download |
|---|---|---|---|---|---|---|
| whisper-base fp32 enc / q4 dec | WebGPU | 5.7 s | 13.1 s | 0.075 | 19.4 s | 199 MB |
| whisper-base fp16 enc / q4 dec | WebGPU | 3.9 s | 11.7 s | 0.067 | 16.2 s | 160 MB |
| whisper-base q8 | WASM | 3.7 s | 45.5 s | 0.263 | 49.8 s | 76 MB |
| whisper-small fp16 enc / q4 dec | WebGPU | 5.7 s | 29.2 s | 0.168 | 35.6 s | 393 MB |
| whisper-small q8 | WASM | 8.1 s | 432.7 s | **2.50** | 441.5 s | 240 MB |

- **whisper-small on WASM: too slow for CPU fallback.** 7.2 min for 2:53 of audio (2.5× slower than real time), so a 1-hour lecture would take ~2.5 hours. Its long-algo 0–600 s row (row 28) was skipped. There's no WER for it: the short clips have no reference transcript, and WER is measured only on long-algo against `long-algo.srt`.
- whisper-base on WASM runs ~4× faster than real time (RTF 0.26), so it stays the CPU-fallback candidate and keeps its long-algo row.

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

vad-web merges almost everything into a few long regions, so it removes little silence. The pick waits on one test: transcribe only the silence regions with the Spike A front-runner and count invented text (runs right after Spike A).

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
