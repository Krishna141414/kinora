# Research: Phase 0, step 2 (Last30days)

> Status: **paused on 2026-12-10 at Krishna's request.** This holds everything found so far. Nothing in here is a measured Kinora number. These are leads to check in Phase 1 spikes and later phases.
> Raw engine output is saved locally in `~/Documents/Last30Days/*-raw-v3.md` (outside the repo).

## Topic status

| # | Topic (BUILD_PROMPT Phase 0 step 2) | Pre-research web search | Last30days engine run | Post-engine web supplements (2–3) | Status |
|---|---|---|---|---|---|
| 1 | In-browser Whisper WebGPU | ✅ | ✅ 22 items (Reddit 2, HN 7, dev.to 12, GitHub 1) | ❌ not run | **Partly done** |
| 2 | Video/lecture search UX | ✅ | ✅ 23 items, but mostly off-topic; Reddit timed out | ❌ not run | **Partly done** (weak community evidence) |
| 3 | Hinglish speech recognition | ✅ | ✅ 26 items (Reddit 7, HN 1, GitHub 18) | ❌ not run | **Partly done** |
| 4 | CLIP in the browser | ✅ | ✅ 18 items; Reddit partial (timeout) | ❌ not run | **Partly done** |
| 5 | Liquid Glass web UI | ✅ (one search) | ❌ stopped mid-run, no output | ❌ not run | **Not done** |

**Left to do to finish step 2:** the Liquid Glass engine run, 2–3 post-engine web supplements for each of the 5 topics, then a final pass that cuts this list to the 10–15 findings BUILD_PROMPT asks for.

**Coverage caveat:** Reddit blocked most requests in this session (HTTP 403/429), so the community signal comes mainly from Hacker News, dev.to and GitHub. X and YouTube aren't configured. Treat the lists below as leads, not consensus.

---

## Findings so far (copy / avoid)

### In-browser Whisper on WebGPU (topic 1)

1. **Copy: chunk long audio explicitly.** Whisper works in 30 s windows. If `chunk_length_s` isn't set, Transformers.js keeps only the first 30 s and logs a warning. Our streaming 30 s chunks (ARCHITECTURE §5.1/§5.3) already avoid this. Verify in Spike A. ([Transformers.js WebGPU guide](https://huggingface.co/docs/transformers.js/guides/webgpu), [whisper-web](https://github.com/xenova/whisper-web))
2. **Copy: dedupe chunk seams by timestamp, not text.** A commenter on a Whisper-in-browser write-up warns that overlap windows duplicate words at the seam. Their advice is to ask for word timestamps and dedupe on time. This goes into the `asr.worker` stitching and `packages/core/segment` tests. ([dev.to, aistackguide comment](https://dev.to/aiacstudio/running-whisper-locally-in-the-browser-with-webgpu-wasm-zero-audio-uploads-27s-cached-5134))
3. **Copy: check `shader-f16` in the laptop check.** In a WebGPU upscaling benchmark, having shader-f16 was a 5–8× difference ("206 ms/frame vs 1,067–1,765 ms/frame"). Spike A should log `adapter.features.has('shader-f16')` and use it to pick fp16 or fp32 dtypes per tier. This sits with Krishna's `powerPreference: 'high-performance'` request. ([dev.to, userxnom comment](https://dev.to/flreey/running-real-esrgan-video-upscaling-in-a-browser-tab-with-webgpu-43bk))
4. **Avoid: benchmarking only the fast part.** "Benchmark LiteRT.js Without Confusing WebGPU with a Faster App" argues that browser benchmarks often time only the easiest step. Spike A and the TESTING §8.4 speed numbers should time the whole path: download, model load, decode, inference and time to searchable. ([dev.to](https://dev.to/gde/benchmark-litertjs-without-confusing-webgpu-with-a-faster-app-2e0n))
5. **Copy: cap the WebCodecs decode queue in a worker.** One builder keeps `decodeQueueSize` under about 18 in a Web Worker with OffscreenCanvas to avoid tab OOMs on 1080p MP4. This is relevant to `media.worker` frame sampling and Spike B's bounded memory. ([dev.to, zuhalsicim comment](https://dev.to/cnych/running-2x-ai-video-image-upscaling-locally-in-the-browser-with-webgpu-webcodecs-1co6))
6. **Copy: treat model delivery as a versioned pipeline.** A team shipping ONNX Runtime Web + WebGPU in production says pinned, versioned model specs made loading and fallbacks much less fragile. This matches our pinned `revision` registry (ARCHITECTURE §6.1). ([dev.to, sharksevenro comment](https://dev.to/mccormick_93069724e00338c/a-video-background-remover-that-runs-entirely-in-the-browser-webgpu-webcodecs-3em0))
7. **Avoid: leading with "runs in your browser, no upload".** That pitch is getting crowded this month: an in-browser video editor running Whisper + TTS ([RabbitEdit on dev.to](https://dev.to/monotonic_stack/i-built-a-free-ai-video-editor-where-whisper-tts-and-export-all-run-in-the-browser-39i)) and a "Show HN: AI tools that run in browser via WebGPU with no uploads" ([offlaneai, 40 pts](https://offlaneai.com/)). Kinora's landing copy should lead with All Moments, screen search and Hinglish. Privacy is a supporting point, not the headline.
8. **Note: other in-browser ASR exists.** Parakeet v3 on WebGPU is being used for client-side transcription ([dev.to](https://dev.to/maikidev/client-side-audio-transcription-using-parakeet-v3-and-webgpu-1916)). It's not a Hindi model (see finding 13), so it's only worth a look as an English Fast-tier candidate in Spike A.

### Video / lecture search UX (topic 2)

9. **The field: mostly single jumps or uploads.** Existing tools include a research prototype, [LECTURE4ALL (ACL 2025)](https://preview.aclanthology.org/setup/2025.acl-demo.59) (vector DB + precise timestamps); study layers such as [Overly](https://producthunt.com/products/overly-smart-study-layer) ("jump to the exact timestamp where a topic is explained"); YouTube extensions ([TimeCue](https://chromewebstore.google.com/detail/foibhpoeonggdcolhhabemajmblghgbh), [YouTube Smart Video Search](https://chromewebstore.google.com/detail/youtube-smart-video-searc/pphhmgchpeeicedjlmeiffphlcnmciba)); upload-and-index tools ([ScreenApp](https://www.screenapp.io/blog/how-to-search-inside-video), [TubeInside](https://www.producthunt.com/p/tubeinside/tubeinside-ai-semantic-video-search)); and LMS-integrated [Panopto Access AI](https://www.panopto.com/blog/ai-video-search-canvas-student-learning/). **Copy:** Panopto puts everything inside the player with no new interface, which supports our finder bar over the player. **Avoid:** upload-first flows. None of these, as described, label *which* moments explain a topic. That gap is Kinora's All Moments + depth labels. All of these claims are vendor descriptions, not tested.
10. **Gap:** this window had no useful community discussion of lecture-search UX (the engine results were off-topic). Recheck in Phase 15 (landing) with a fresh run.

### Hinglish speech recognition (topic 3)

11. **Spike A candidates: open Hinglish ASR models.** [Shunya zero-stt-hinglish](https://huggingface.co/shunyalabs/zero-stt-hinglish) (Whisper Medium post-trained on code-switched speech; outputs **mixed script**, with English in Latin and Hindi in Devanagari); [Srota](https://huggingface.co/Surajgameramp/srota) (Qwen3-ASR-0.6B fine-tune, Apache-2.0, same mixed-script output); [Nemotron-3.5 Hinglish 0.6B](https://huggingface.co/addyo07/nemotron-3.5-0.6b-hinglish). Mixed-script output fits our phonetic key well. **To check with the HF MCP in Phase 1:** ONNX / Transformers.js support, size, licence. All model-card claims are self-reported.
12. **Expect high Hinglish error rates, and boost vocabulary.** A Deepgram article (May 2026, vendor) reports Hinglish WER from 26.97% to 69.53% across models on the same audio, and uses runtime "keyterm prompting" to fix domain terms. That backs our Subject words approach (PRD F-05) and an honest WER baseline (TESTING §8.4). ([Deepgram](https://deepgram.com/blog/hinglish-voice-ai-speech-recognition))
13. **Avoid: English-only models on Hinglish.** A real project reports inaccurate Hindi–English captions with its default English Parakeet model. ([PeakCut issue #17](https://github.com/haziqahmedqasmi/PeakCut/issues/17))
14. **Eval/V3 data lead:** OpenSLR-104 (about 90 h of Hindi-English spoken-tutorial speech, IIT Bombay) is used by the Hinglish models above, and [HiACC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12329218/) is another code-switched corpus. Both are possible V3 fine-tuning or eval sources. Check licences before use.
15. **Users really type Roman Hinglish.** An app's issue tracker shows quick notes like "kal subah 9 baje bank jaana hai" failing to parse, which is the same Roman-script Hinglish our search has to match. ([engram issue #30](https://github.com/pavitra14/engram/issues/30))

### CLIP in the browser (topic 4)

16. **Spike C candidate: MobileCLIP2 with Transformers.js on WebGPU.** There's an ONNX port loaded with `device: 'webgpu'` and size variants ([plhery/mobileclip2-onnx](https://huggingface.co/plhery/mobileclip2-onnx)), plus a reference demo ([webml-community/mobileclip-webgpu](https://huggingface.co/spaces/webml-community/mobileclip-webgpu/blob/main/main.js)). A shipped Rust app defaults to MobileCLIP-S2 (512-dim, 256 px) and offers SigLIP-base (768-dim) as the higher-quality option ([memvid-core](https://docs.rs/memvid-core/latest/src/memvid_core/clip.rs.html)).
17. **Avoid: INT8-quantised vision models without testing.** memvid-core warns that INT8 CLIP models fail on some platforms (missing ConvInteger). Test fp16 first in Spike C. Also note DATABASE §6's Int8 quantisation applies to *stored vectors*, which is a different thing and is fine.
18. **Size expectation:** a fully client-side CLIP text-to-image search write-up reports a model of about 150 MB, cached by the browser (anecdotal). ([dev.to](https://dev.to/dev48v/i-built-a-text-to-image-search-engine-that-runs-entirely-in-the-browser-55n))

### Liquid Glass web UI (topic 5, pre-research search only)

19. **Copy: hardcode values in `-webkit-backdrop-filter`.** Safari still needs the prefix, and CSS custom properties don't resolve inside `-webkit-backdrop-filter`. Our `glass.css` recipe (DESIGN_SYSTEM §6.1) already uses literal values. Keep it that way and never tokenise that one line. ([buildmvpfast](https://www.buildmvpfast.com/blog/liquid-glass-css-backdrop-filter-recipes-2026))
20. **Avoid: SVG refraction.** `backdrop-filter` can't displace pixels, and the SVG-filter workaround renders properly only in Chromium (Firefox and WebKit show just the blur). Blur + saturate + edge + shine, as specified, is the right scope. ([Frontend Masters](https://frontendmasters.com/blog/liquid-glass-on-the-web/), [LogRocket](https://blog.logrocket.com/how-create-liquid-glass-effects-css-and-svg/))
21. **Copy: a fallback ladder and few layers.** Practitioners recommend a solid readable base, then blur via `@supports`, gated by `prefers-reduced-transparency` / `prefers-contrast`. Each `backdrop-filter` element costs its own texture. This matches DESIGN_SYSTEM §6.1 fallbacks and the max-4-layers rule. **Proposal for Phase 5 (needs Krishna's OK, not in the docs yet):** a `prefers-contrast: more` → solid fallback. ([dev.to, "Liquid Glass needs a ladder"](https://dev.to/dimonb19a/liquid-glass-needs-a-ladder-394j), [buildmvpfast](https://www.buildmvpfast.com/blog/liquid-glass-css-backdrop-filter-recipes-2026))
