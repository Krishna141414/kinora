# PROGRESS — Kinora

## Now
**Phase 0 (Setup, research, plan): done.** PR #1 reviewed (GStack `/review`), fixed and squash-merged into `main`; production at https://usekinora.vercel.app (alias `kinora-lake.vercel.app`). **Next: Phase 1 (tech spikes), after Krishna says "next".** First job in Phase 1: chase the Vitest flake (Open issues).
Repo https://github.com/Krishna141414/kinora · PR https://github.com/Krishna141414/kinora/pull/1

## Phase 0 steps (BUILD_PROMPT §Phase 0)

| Step | What | Status |
|---|---|---|
| 1 | Confirm pre-flight checklist (§0) | ✅ 2026-12-10, all 7 items confirmed by Krishna |
| 2 | Last30days research → `docs/research.md` | ✅ 2026-12-11. All 5 engine runs + 2–3 web searches per topic, cut to 15 findings |
| 3 | Scaffold monorepo (ARCHITECTURE §2) | ✅ 2026-12-11. `dev`, `build`, `lint`, `typecheck`, `test` all pass locally |
| 4 | `PROGRESS.md`, `DECISIONS.md`, `plans/`, `CHANGELOG.md`, `README.md`, `LICENSE` | ✅ 2026-12-11 |
| 5 | `.github/` issue form, PR template, CI | ✅ CI green on every PR #1 push |
| 6 | shadcn init + shadcn MCP | ✅ Krishna confirmed `/mcp` shows shadcn Connected |
| 7 | GitHub repo `Krishna141414/kinora` + push | ✅ public, 6 topics; all commits rewritten to the GitHub noreply email before the first push |
| 8 | Vercel project `kinora` (root `apps/web`) + preview deploy | ✅ Node 24.x, framework Next.js; preview READY (HTTP 200). Web Analytics enabled in the dashboard by Krishna; `@vercel/analytics` arrives in Phase 14 with the opt-out |
| 9 | Branch protection on `main` (after CI has run once) | ✅ PR + `lint · typecheck · test · build` required, branch up to date, admins included, no force-push/deletion, 0 approvals (solo) |
| 10 | `/superpowers:brainstorm` + `write-plan` → `docs/plans/v1-plan.md` | ✅ roadmap with gates, risks and a Review focus; early eval gate (option B) added to the docs |

## Done so far
- Pre-flight verified: Node v26.14.0, npm 11.21.3, Git 2.52, Python 3.12.10, gh 2.106 (logged in as `Krishna141414`), Vercel MCP logged in (`krishna141414`, Hobby). Chrome WebGPU hardware-accelerated on the RTX 5060; 2FA on for GitHub + Vercel.
- **transformers-js skill** installed globally by copying it from the `huggingface-skills` marketplace into `~/.claude/skills/transformers-js/` (the marketplace manifest only offers `hf-cli`, so `claude plugin install transformers-js@huggingface-skills` doesn't work).
- **Research** (`docs/research.md`): the biggest finding is an open Transformers.js bug where Whisper on WebGPU leaks GPU memory on every chunk when timestamps are on. Spike B now has to log GPU memory across the 60-minute file.
- **Approved items applied** (all logged in `docs/DECISIONS.md`): D1 (Lumen only for found moments), D2 (panel widths), D3 (phone layout reference), D4 (pre-paint settings in localStorage), D5 (high-contrast + forced-colours solid glass), Spike A device check (`powerPreference`, GPU log, integrated-GPU tip, `shader-f16`), LICENSE (MIT, Krishna Kushwah), secrets pre-commit check (tested: it blocked a staged `.env.local`), placeholder scripts, branch protection after the first CI run.
- **Scaffold:** npm workspaces (`apps/web`, `packages/core`, `packages/ml`, `apps/extension` README), strict `tsconfig.base.json`, Prettier, root ESLint flat config (boundaries, `react/no-danger`, jsx-a11y, no colour literals in `components/**`; all rules checked against deliberately bad files), Vitest projects, Next.js 16.5.1 static export, shadcn/ui (Radix, neutral placeholder palette until Phase 5).

- **PR #1 review** (GStack `/review`: security, testing, simplification, cross-cutting + edge-case audit): 19 findings, all real ones fixed. The big two: the `@kinora` npm scope belongs to a third party, so workspace deps now use `file:` paths; the secrets check skipped UTF-16 files and never ran in CI (now it decodes UTF-16 and CI runs `--all`). Plus: wider env/key/media blocking, full pattern + CLI tests, no `passWithNoTests`, web Vitest project, Dexie only in `lib/db`, colour rule on `app/**`, CI never cancels `main`, actions pinned to SHAs, one root Vitest config, no duplicate `shadcn`.

## Heads-ups noted (no decision needed)
- Visual screenshot baselines must be made on Linux in CI. Add an "update snapshots" CI job in Phase 5.
- Check Vercel's supported Node versions in step 8. If 26 isn't offered, Vercel builds with the newest it has, and CI stays on 26 (`.nvmrc`). `package.json` has no `engines` field on purpose, so Vercel won't refuse to build.
- Vercel may need its GitHub app authorised once (Krishna clicks).
- Krishna is gathering Phase 1 test clips: 2 min English, 2 min Hinglish, 2 min VS Code (font 18+), 2 min slides/diagrams, one 60-min file.
- Phase 5 (from the PR #1 review): start the `@theme` block with `--color-*: initial;` so Tailwind's built-in palette (`bg-blue-500`, `bg-white`) can't bypass the tokens; switch the `web` Vitest project to `happy-dom` when the first UI test lands.
- **Between phases, remind Krishna about the GStack upgrade** (1.109.2.0 → 1.110.3.0 available; he said "not now" on 2026-12-11).
- Phase 5 proposals from research (need Krishna's OK then): measure glass blur 22 px vs 16 px on an integrated GPU and a phone; add "no glass nested inside glass" to DESIGN_SYSTEM §6.4.

## Open issues
- **Vitest flake (must be resolved before Phase 1 continues):** seen in local Git Bash runs in bursts (once at 12:19, then a streak of ~6 failures at 12:47–12:51 on 2026-12-11), never in PowerShell and never in CI (3 green runs). Symptom: `TypeError: Cannot read properties of undefined (reading 'config')` at the first `describe`, "no tests". From vitest's source, the test file got a **second instance** of vitest's runner module that never had its collector context set, so the module was evaluated twice. Ruled out: drive-letter case (`d:` vs `D:`), `PWD`/`OLDPWD`/`SHELL`/`MSYSTEM`/`TERM`, pool (`forks` vs `threads`), the results cache, running lint or `npm install` right before (0/41 failures in targeted retries afterwards). Next step at the start of Phase 1: run a long Git Bash loop with a diagnostic that logs the resolved vitest path on failure, and add a real `packages/core` test to see whether package projects are affected too.
- Vercel's first build (from this branch, oddly marked production) failed because Vercel installs only the `apps/web` workspace, so root-level `typescript` was missing. Fixed by declaring `typescript` in `apps/web`. Nothing went live from the failed build.
- Last30days: Reddit returned HTTP 403/429, and X/YouTube aren't configured, so research leaned on HN, dev.to, GitHub and the web.
