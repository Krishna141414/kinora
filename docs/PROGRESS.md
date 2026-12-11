# PROGRESS — Kinora

## Now
**Phase 0 (Setup, research, plan): in progress. Steps 1–6 done locally; waiting on Krishna before step 7 (push to a public GitHub repo).**
Branch `chore/phase-0-setup` · Ponytail `lite` ("Lighter") · nothing pushed yet (no GitHub remote exists).

## Phase 0 steps (BUILD_PROMPT §Phase 0)

| Step | What | Status |
|---|---|---|
| 1 | Confirm pre-flight checklist (§0) | ✅ 2026-12-10, all 7 items confirmed by Krishna |
| 2 | Last30days research → `docs/research.md` | ✅ 2026-12-11. All 5 engine runs + 2–3 web searches per topic, cut to 15 findings |
| 3 | Scaffold monorepo (ARCHITECTURE §2) | ✅ 2026-12-11. `dev`, `build`, `lint`, `typecheck`, `test` all pass locally |
| 4 | `PROGRESS.md`, `DECISIONS.md`, `plans/`, `CHANGELOG.md`, `README.md`, `LICENSE` | ✅ 2026-12-11 |
| 5 | `.github/` issue form, PR template, CI | ✅ written. CI hasn't run yet (no remote) |
| 6 | shadcn init + shadcn MCP | 🟡 init done, `.mcp.json` written. **Krishna:** restart VS Code / Claude Code and confirm `/mcp` shows shadcn Connected |
| 7 | GitHub repo `Krishna141414/kinora` + push | ⬜ **Waiting on Krishna** (see open issues: commit email) |
| 8 | Vercel project `kinora` (root `apps/web`) + preview deploy | ⬜ |
| 9 | Branch protection on `main` (after CI has run once) | ⬜ |
| 10 | `/superpowers:brainstorm` + `write-plan` → `docs/plans/v1-plan.md` | ⬜ |

## Done so far
- Pre-flight verified: Node v26.14.0, npm 11.21.3, Git 2.52, Python 3.12.10, gh 2.106 (logged in as `Krishna141414`), Vercel MCP logged in (`krishna141414`, Hobby). Chrome WebGPU hardware-accelerated on the RTX 5060; 2FA on for GitHub + Vercel.
- **transformers-js skill** installed globally by copying it from the `huggingface-skills` marketplace into `~/.claude/skills/transformers-js/` (the marketplace manifest only offers `hf-cli`, so `claude plugin install transformers-js@huggingface-skills` doesn't work).
- **Research** (`docs/research.md`): the biggest finding is an open Transformers.js bug where Whisper on WebGPU leaks GPU memory on every chunk when timestamps are on. Spike B now has to log GPU memory across the 60-minute file.
- **Approved items applied** (all logged in `docs/DECISIONS.md`): D1 (Lumen only for found moments), D2 (panel widths), D3 (phone layout reference), D4 (pre-paint settings in localStorage), D5 (high-contrast + forced-colours solid glass), Spike A device check (`powerPreference`, GPU log, integrated-GPU tip, `shader-f16`), LICENSE (MIT, Krishna Kushwah), secrets pre-commit check (tested: it blocked a staged `.env.local`), placeholder scripts, branch protection after the first CI run.
- **Scaffold:** npm workspaces (`apps/web`, `packages/core`, `packages/ml`, `apps/extension` README), strict `tsconfig.base.json`, Prettier, root ESLint flat config (boundaries, `react/no-danger`, jsx-a11y, no colour literals in `components/**`; all rules checked against deliberately bad files), Vitest projects, Next.js 16.5.1 static export, shadcn/ui (Radix, neutral placeholder palette until Phase 5).

## Heads-ups noted (no decision needed)
- Visual screenshot baselines must be made on Linux in CI. Add an "update snapshots" CI job in Phase 5.
- Check Vercel's supported Node versions in step 8. If 26 isn't offered, Vercel builds with the newest it has, and CI stays on 26 (`.nvmrc`). `package.json` has no `engines` field on purpose, so Vercel won't refuse to build.
- Vercel may need its GitHub app authorised once (Krishna clicks).
- Krishna is gathering Phase 1 test clips: 2 min English, 2 min Hinglish, 2 min VS Code (font 18+), 2 min slides/diagrams, one 60-min file.
- Phase 5 proposals from research (need Krishna's OK then): measure glass blur 22 px vs 16 px on an integrated GPU and a phone; add "no glass nested inside glass" to DESIGN_SYSTEM §6.4.

## Open issues
- **Commit email:** every local commit is authored as Krishna's personal Gmail. A public push would publish it. Options: rewrite the unpushed commits to the GitHub noreply address, or push as is. Krishna to decide before step 7.
- Vitest failed once (run right after an `npm install`) and then passed 6 runs in a row. Couldn't reproduce. Watch CI.
- Last30days: Reddit returned HTTP 403/429, and X/YouTube aren't configured, so research leaned on HN, dev.to, GitHub and the web.
