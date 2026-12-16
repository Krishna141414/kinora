# Extension

The Kinora Chrome extension (Manifest V3, built with WXT): a side panel next to any YouTube video that searches what was said and shows every moment. Part of V1 since the 2026-12-15 replan. Design: `docs/ARCHITECTURE.md` §11.

**Phase X (now):** only `lab*` entrypoints (spikes, never shipped). `npm run build:extension:lab` builds them into `.output/chrome-mv3-dev/`; `npm run lab:ext -- --spike <id>` loads that build into Krishna's installed Chrome (see `docs/plans/phase-x.md`). `npm run build:extension` is the release build: lab entrypoints are filtered out and `scripts/check-no-lab.mjs` fails the build if any reach it. The real extension is built in Phases 7–8.

`scripts/copy-runtime.mjs` copies ONNX Runtime's WASM files and Tesseract's worker, cores and English data into `public/vendor/` before each build, so no code or WASM is loaded from a CDN.
