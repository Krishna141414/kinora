# Kinora

**Find that part of any video.**

Kinora searches inside long videos for what was said, what was written on screen and what was shown. It lists every moment a topic comes up, marks which ones actually explain it, and jumps the video to that second. It works in English, Hindi and Hinglish, and everything runs in your browser.

It comes as two parts, both in V1: a **Chrome extension** that opens a side panel next to any YouTube video and searches it right there, and a **website** for your own video files (lecture recordings, downloaded courses).

> Being built. V1 isn't ready yet. The plan and specs are in [`docs/`](docs/).

## Develop

Needs Node 26 (see `.nvmrc`).

```powershell
npm install
npm run dev        # http://localhost:3000
npm run lint; npm run typecheck; npm test; npm run build
```

## Licence

Free for personal and educational use; commercial use requires permission.

Kinora is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE) (`PolyForm-Noncommercial-1.0.0`). Required Notice: Copyright (c) 2026 Krishna Kushwah. Commits made before 2026-12-16 were released under MIT, and the code in those commits stays available under MIT; all new code from 2026-12-16 on is PolyForm Noncommercial. Third-party libraries, fonts and models keep their own licences.
