# Spike results — Phase 1

> Numbers from Krishna's laptop, raw JSON in `evals/private/spikes/` (gitignored). Plan: `docs/plans/phase-1.md`. Filled in task by task; the per-spike tables and the model registry are completed in Task 10.

**GPU adapter (every run):** vendor `nvidia`, architecture `blackwell` (RTX 5060 Laptop), `shader-f16` yes, maxBufferSize 2 GiB, 16 GB device memory, 24 threads. Chrome 158, separate lab profile.

## Spike C — CLIP (pictures and diagrams)

### MobileCLIP2-S2 load failure (2026-12-14)
- **What happened:** all 3 prefetch passes showed `error` for `mobileclip2-s2` (webgpu, fp32). The JSON had `ModelFileNotFoundError` for `.../plhery/mobileclip2-onnx/resolve/<rev>/onnx/onnx/s2/vision_model.onnx`.
- **Cause (ours, not the model's):** Transformers.js 4.3.2 always puts its `onnx/` subfolder in front of `model_file_name`, and our spike passed `onnx/s2/vision_model`, so the path became `onnx/onnx/…`. The repo has the files at `onnx/s2/{vision,text}_model.onnx` (143 MB + 254 MB, fp32 only).
- **Fix:** `model_file_name: 's2/vision_model'` / `'s2/text_model'` in `apps/web/app/lab/spikes/clip.ts`.
- **Result:** fixed. MobileCLIP2-S2 downloaded and loaded in 249 s (download included, ~400 MB). It stays in the timed comparison as a reference only: its apple-amlr licence likely can't ship.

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
