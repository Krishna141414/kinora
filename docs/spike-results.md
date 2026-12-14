# Spike results — Phase 1

> Numbers from Krishna's laptop, raw JSON in `evals/private/spikes/` (gitignored). Plan: `docs/plans/phase-1.md`. Filled in task by task; the per-spike tables and the model registry are completed in Task 10.

**GPU adapter (every run):** vendor `nvidia`, architecture `blackwell` (RTX 5060 Laptop), `shader-f16` yes, maxBufferSize 2 GiB, 16 GB device memory, 24 threads. Chrome 158, separate lab profile.

## Spike C — CLIP (pictures and diagrams)

### MobileCLIP2-S2 load failure (2026-12-14)
- **What happened:** all 3 prefetch passes showed `error` for `mobileclip2-s2` (webgpu, fp32). The JSON had `ModelFileNotFoundError` for `.../plhery/mobileclip2-onnx/resolve/<rev>/onnx/onnx/s2/vision_model.onnx`.
- **Cause (ours, not the model's):** Transformers.js 4.3.2 always puts its `onnx/` subfolder in front of `model_file_name`, and our spike passed `onnx/s2/vision_model`, so the path became `onnx/onnx/…`. The repo has the files at `onnx/s2/{vision,text}_model.onnx` (143 MB + 254 MB, fp32 only).
- **Fix:** `model_file_name: 's2/vision_model'` / `'s2/text_model'` in `apps/web/app/lab/spikes/clip.ts`.
- **Result:** fixed. MobileCLIP2-S2 downloaded and loaded in 249 s (download included, ~400 MB). It stays in the timed comparison as a reference only: its apple-amlr licence likely can't ship.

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
