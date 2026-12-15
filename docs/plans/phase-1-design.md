# Phase 1 design: how the spikes run

> Spec for *what* each spike proves: BUILD_PROMPT.md §Phase 1 (+ ARCHITECTURE §5–7, SECURITY §3–4). This file covers *how* they run on Krishna's laptop. Plan: `docs/plans/phase-1.md`.

## Intent
Prove ASR, long audio + VAD, OCR + CLIP, Hinglish search + spans, subject words, PDFs and storage size in a real browser on Krishna's laptop (RTX 5060) and in WASM mode, then choose every model with numbers, not guesses.

## Approaches considered
| | Approach | Trade-off | Picked |
|---|---|---|---|
| **a** | Claude drives Krishna's installed Chrome through Playwright; each spike writes JSON results that Claude reads | Krishna's time is near zero; risk that an automated Chrome lands on the Intel GPU (guarded below) | ✅ Krishna, 2026-12-13 |
| b | Krishna clicks through `/lab` and pastes numbers | Simple, but hours of Krishna's time, mostly waiting on 53-minute runs | — |

## Decided by Krishna (2026-12-13)
- Launch **his installed Chrome** (`C:\Program Files (x86)\Google\Chrome\Application\chrome.exe`, v158), **headed**: never Playwright's bundled Chromium or the headless shell, because the Windows/NVIDIA "High performance" setting is tied to that exe.
- **Separate temporary profile**, never his real Chrome profile.
- **Every run starts with a GPU guard:** log the WebGPU adapter's vendor / architecture / description and `shader-f16` into the results. If it isn't the NVIDIA GPU, **stop and tell Krishna**; never record numbers from the Intel chip.
- **Before the 53-minute runs, tell Krishna** so he can plug in the charger, switch to the best performance mode (the laptop is on ASUS "Silent" now) and leave it alone.
- The Mediabunny install is committed with Spike B.

## Claude's calls (correct any of them)
1. **One lab profile, reused:** `%LOCALAPPDATA%\Temp\kinora-lab-chrome`. Models (~4 GB across candidates) download once; a `--fresh-profile` flag wipes it for the cold-download measurements.
2. **GPU memory comes from `nvidia-smi`**, polled by the driver every second (no web API exposes it). It reads the whole GPU, so each run records a baseline first and reports the delta. That's why the laptop has to be left alone.
3. **Safety stop:** the open Whisper leak (research #1; issues #1967 and #1739 are still open, fix PR #1755 unmerged) once took Chrome to 56 GB. The driver kills the run if GPU memory passes **7,600 MiB** (of 8,151) or Chrome's processes pass **10 GB** private memory (of 15.6 GB RAM), and records where it stopped.
4. **Raw results never enter git:** full JSON (transcripts, OCR text) goes to `evals/private/spikes/` (gitignored and blocked by the secrets check). `docs/spike-results.md` holds only numbers and decisions; `long-algo` is MIT OCW content.
5. **Query and relevance labels** for Spike D (15 queries) and the picture queries in Spike C are drafted by Claude from the transcripts and from looking at the frames; Krishna reviews them in `spike-results.md`.
6. **The two 53-minute runs are batched into one session** (ASR with the memory log, then vision), with one heads-up message before it.
7. **WASM runs on a 10-minute slice** of `long-algo` and the short clips; a full 53-minute WASM run would take hours, so it's extrapolated and labelled as extrapolated.
8. **Cross-browser codec check** (Spike B) uses Edge (installed) and Playwright's own Firefox build (Firefox isn't installed). No GPU numbers come from those.
9. **The Devanagari print test** (Spike F) uses the same installed Chrome exe in headless mode, because `page.pdf()` only works headless. It's a text-shaping check with no GPU numbers.
10. **ASR candidates widened** after an HF MCP check: besides stock `whisper-base` / `-small` / `-large-v3-turbo`, two Hinglish models now have Transformers.js ports: `onnx-community/Whisper-Hindi2Hinglish-Apex-ONNX` (large-v3-turbo fine-tune, Apache-2.0, writes Roman-script Hinglish) and `onnx-community/zero-stt-hinglish-ONNX` (Whisper Medium, OpenRAIL). A community port of Oriserve's `Whisper-Hindi2Hinglish-Swift` (whisper-base size, Apache-2.0) is tried as a Fast-tier Hinglish option if it loads.
11. **Long runs keep the screen awake** (Screen Wake Lock in `/lab`) so Windows doesn't sleep mid-run.

## Needs Krishna's OK during the phase (flagged, not blocking the start)
- **Licences:** MobileCLIP2's ONNX port is `apple-amlr` (Apple research licence, usually non-commercial); `zero-stt-hinglish` is OpenRAIL (use restrictions). Testing them in a spike is fine; shipping either needs his OK.
- **`@pdf-lib/fontkit`** (not on the pre-approved list) is needed to even try Devanagari in pdf-lib. Without it, Spike F cites pdf-lib's known lack of complex-script shaping instead of demonstrating it.
- **No medical clip** for Spike E's "medical terms" test. SQL terms are tested on the GROUP BY clips; medical waits for a clip (a 2-minute physio explanation would do).
- **Hinglish quality number:** there's no reference transcript for `GROUP BY HINGLISH`. Optional: Krishna corrects the best model's transcript (~20 min) into `evals/private/`, which gives a real Hinglish WER. Without it, Hinglish quality is judged side by side.

## Goals / non-goals
- **Goals:** numbers for every spike, model choices for both tiers with licences, a 53-minute run with bounded memory, Roman→Devanagari and picture queries that work, EXPLAINED above MENTIONED.
- **Non-goals:** production code. Spike code lives under `/lab` and is rewritten test-first in Phases 2–3. Only small helpers that will move to `packages/core` or `packages/ml` get unit tests now.
- **Anti-goals:** numbers from the Intel GPU; a run that freezes the laptop; third-party transcripts in git; a `/lab` route in the production build.
