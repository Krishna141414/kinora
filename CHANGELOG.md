# Changelog

All notable changes to Kinora are listed here. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versioning: [SemVer](https://semver.org/).

## [Unreleased]

### Changed
- Licence changed from MIT to the PolyForm Noncommercial License 1.0.0 (Krishna Kushwah): free for personal and educational use; commercial use requires permission. Commits before this change stay MIT. `LICENSE`, every `package.json`, README and CLAUDE.md updated; every dependency licence checked as compatible.
- Approved for later phases: `@wxt-dev/module-react` (extension React module) and the Fontsource Geist, Geist Mono and Noto Sans Devanagari font packages.
- Replanned V1 (approved 2026-12-15): V1 is now the Chrome extension on YouTube plus the website, shipped together. V2 becomes the AI layer (chat, summary, notes, flashcards, quiz); V3 adds an own Hinglish speech model, playlist search, offline use and Firefox. Every spec was updated; the old plan is archived in `docs/history/`.
- New phase map: extension spikes (Phase X) after the core engine, one shared panel (`packages/ui`) used by both the extension and the website, shared storage code (`packages/db`), then the extension, the website, landing, trust, tests, evals, polish, Chrome Web Store and ship (Phases 3–18).
- The website's planned "Capture mode" (sharing a tab to transcribe it) is dropped: the extension's Listen mode does the same job.
- Placeholder scripts point at the new phases (`test:smoke` 14, `eval:report` 15, `build:sample` 12).
- V1 plan gets a Quality plan: each weak spot found in Phase 1 (transcript accuracy, depth labels, first-run download size, testing on slow devices, Hinglish accuracy) now has a phase that fixes or measures it.
- Specs updated to match the Phase 1 decisions: the speech language is detected once per lecture and never forced to Hindi; subject-word correction uses the strict rule (the heard word must also be at least 4 letters); a moment whose depth label isn't confident is shown with no label; cross-origin isolation is planned for the processing routes only.

### Security
- Internal packages are linked with `file:` paths, not `*`: the public npm scope `@kinora` belongs to someone else, so a non-workspace install could otherwise pull their package.

### Fixed
- `npm test` no longer fails on Windows when the folder is opened with a lowercase drive letter (`d:\…`); it goes through `scripts/vitest.mjs`, which upper-cases the drive letter so Vitest loads only one copy of its runner.

### Added
- Phase X extension spikes in a dev-only lab build of the Chrome extension (never in a release build): reading YouTube captions from the player and from the transcript panel, moments in a side panel that move the video, markers on the progress bar, Listen mode (on-device transcription of a video without captions while it plays, with the sound kept on), reading frames for screen search, models cached in the extension, and a guided manual session on real YouTube. Results and proposed decisions are in `docs/spike-results.md` and `docs/DECISIONS.md`; a first `CHROMEWEBSTORE.md` holds the permission reasons and privacy answers.
- The extension's release build now fails if it contains lab files or any web address of remotely hosted code.
- Decided for the YouTube extension: picture search and Copy code read the screen only while the video plays at 1080p or higher; no Slides PDF and no screenshots of YouTube videos; models and saved lectures are kept safe from Chrome's storage clean-up; no cross-origin isolation, so Listen mode works.
- The search engine (`packages/core`, runs in the browser and in Node): transcript readers for YouTube's copy-paste text, `.srt`, `.vtt`, YouTube captions (incl. auto-generated ones that repeat words) and the YouTube transcript panel; Hinglish-aware search (Roman ↔ Devanagari sound-alike matching, English plurals, subject words for SQL, DSA, web dev, ML/AI, medical/physio and general); All Moments with EXPLAINED / EXAMPLE / SHOWN / MENTIONED labels and the words a search didn't find; topic sections and a Topic Index; transcript export as `.txt`, `.srt`, `.vtt` and a Markdown revision sheet with YouTube links; the Lecture Pack format (YouTube Packs hold the index and video id only); safe download file names and a Report-a-problem builder that strips links, paths, file names, quotes, emails and YouTube ids.
- The bug report form asks whether the problem was on the website or in the Chrome extension.
- `npm run core:demo` searches a sample lecture from the terminal; `npm run test:coverage` checks core test coverage (90 % lines minimum).
- Monorepo scaffold: `apps/web` (Next.js static export), `packages/core`, `packages/ml`, `apps/extension` placeholder.
- Strict TypeScript base config, Prettier, ESLint with package boundaries and a no-colour-literal rule for components.
- Vitest across workspaces (`packages/*`, `apps/web`, `scripts`), no `passWithNoTests`; a secrets pre-commit check with tests.
- CI (secrets scan, lint, typecheck, test, build; actions pinned to commit SHAs), bug report form and PR template.
- Production at `usekinora.vercel.app` (alias `kinora-lake.vercel.app`).
- Specs, Phase 0 research (`docs/research.md`), decisions log and progress log.
- Secrets check also runs in CI over every tracked file (`check-secrets.mjs --all`), reads UTF-16 files, and blocks more env/key/media names.
- Dexie may only be imported inside `apps/web/lib/db/**`; the no-colour-literal rule also covers `apps/web/app/**` and `lab()`/`lch()`/`hwb()`/`color()`/`color-mix()`.
- V1 roadmap (`docs/plans/v1-plan.md`) and an early eval gate planned for Phase 3, so `npm run eval:check` guards search changes from Phase 4.
- Phase 1 tech spikes in a dev-only `/lab` (not in the production build): a Chrome driver with an NVIDIA-only GPU check and GPU/RAM safety stops, and spikes for speech models, decoding and voice detection, frames/OCR/picture search, Hinglish search, subject words, PDFs and storage. Results, the model registry and every choice are in `docs/spike-results.md` and `docs/DECISIONS.md`.
