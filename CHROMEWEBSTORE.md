# Chrome Web Store Listing — Kinora

> Last Updated: 2026-12-21
> **Draft from Phase X (spike X7).** Only the single purpose, permission justifications and privacy answers are filled in. Phase 17 completes the listing, graphics, privacy policy URL and version history, and re-checks every answer against the release build.

## Store Listing

**Extension Name:** Kinora

**Single Purpose:** Search inside YouTube lectures and jump to any moment.

**Short description, detailed description, category, language, graphics:** Phase 17.

## Permissions Justification

Matches the permissions Phase X actually needed (`docs/spike-results.md` → X7), approved by Krishna 2026-12-21.

| Permission | Type | Justification |
|------------|------|---------------|
| `https://www.youtube.com/*` | host_permissions | Kinora works only on YouTube lecture pages. It reads the captions the video page has already loaded so the lecture can be searched, marks the moments it finds on the video's progress bar, and moves the video to the moment the user clicks. |
| `sidePanel` | permissions | Kinora's search box, the list of moments and the lecture's topics live in a side panel next to the video, so the user can search and keep watching. |
| `storage` | permissions | Saves the user's settings (keyboard shortcut, whether moment markers show on the progress bar, Listen mode consent) on this device. |
| `offscreen` | permissions | The on-device speech and search models run in a background page, so a long lecture keeps being processed when the user closes the side panel. Nothing is sent anywhere. |
| `unlimitedStorage` | permissions | Kinora keeps its speech and search models (about 0.5–1.2 GB, downloaded once) and the lectures the user has saved on this device, so search works offline and nothing is sent to a server. Without this permission Chrome may delete these files when the disk runs low: the user would lose their saved lectures and wait for the models to download again. Kinora stores nothing else and never stores video or audio. |
| `tabCapture` | optional permissions | Requested only when the user starts Listen mode on a video that has no captions. Kinora then hears the YouTube tab's audio while the user watches and turns it into searchable text on the device. The sound keeps playing for the user, no audio is saved, and capture stops when the user stops Listen mode or leaves the video. |

Not requested: `tabs`, `scripting`, `activeTab`, `<all_urls>`.

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** No. Everything Kinora reads or makes stays on the user's device.

| Data Type | Collected? | Transmitted Off-Device? | Notes |
|-----------|-----------|------------------------|-------|
| Personally identifiable info | No | No | No account, no sign-in |
| Health info | No | No | |
| Financial info | No | No | |
| Authentication info | No | No | |
| Personal communications | No | No | |
| Location | No | No | |
| Web history | No | No | Saved lectures are keyed by the YouTube video id and kept on the device only |
| User activity | No | No | No analytics in the extension |
| Website content | Read on the device only | No | Captions, the tab's audio (Listen mode) and video frames (only at 1080p or higher) are processed on the device into searchable text and numbers. No media is stored. **Phase 17: check whether the form counts on-device processing as collection.** |

**Network requests:** only model files downloaded from Hugging Face (`huggingface.co`, `*.hf.co`). They carry no user data. The extension's content security policy blocks every other host.

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL:** `https://usekinora.vercel.app/privacy`. **Not live yet:** the page is built with the website (SECURITY §11).

## Review Notes

### Known Issues / Limitations
- Tesseract's worker file contains its built-in jsDelivr default URLs. Kinora passes local paths instead, and the CSP blocks jsDelivr, but a reviewer may ask about the strings. Option for Phase 17: strip them from the copied worker.
- Listen mode starts only after the user clicks the toolbar icon (or presses the shortcut) on the video page; Chrome requires that click before a tab can be captured.
