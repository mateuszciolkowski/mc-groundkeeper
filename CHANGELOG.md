# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions: [SemVer](https://semver.org/).

## [0.1.0] — Unreleased

### Added

- Plugin with `/mc-groundkeeper:setup` (new and existing repos, Interview and Brief modes), `/mc-groundkeeper:audit` and `/mc-groundkeeper:evolve`.
- Blueprint schema and a zero-dependency generator (`validate`, `generate`, `--dry-run`) that never overwrites user changes (`<file>.new` on conflict).
- Generated agent layer: `AGENTS.md`/`CLAUDE.md` with budgets, `.ai/` hooks (doc guard, ratchet, knowledge injection, push guard, unicode guard, open-questions check, PR check), repo skills, ADR/lesson/area-note knowledge system, `PRODUCT.md`, PR/MR templates, CODEOWNERS and agent-layer CI for GitHub and GitLab.
- `/mc-groundkeeper:review`: read-only lenses (security dataflow and access, quality, architecture) on one frozen diff, a verifying summary, and a versioned report in the git dir that the address-review skill reads; posting to a PR/MR only after the user's reply. Optional repo skill through the new blueprint field `agents.skills`, with the read-only `review-lens` agent.
- `/mc-groundkeeper:address-review`: judges review feedback from a GitHub PR, a GitLab MR, pasted comments or a saved review report, fixes each valid finding in its own verified local commit and asks the open decisions once at the end; review text is treated as data, nothing is posted, resolved or pushed. Read-only `gh`/`glab` scripts with tests. Optional repo skill through `agents.skills`.
- Stack recipes: Python + uv, TypeScript + pnpm/Vite/React, Node backend, Go.
- Human in the loop is a setup choice (`oversight.remote`: `ask`, the default, or `auto`), read by the push guard, `.claude/settings.json`, `AGENTS.md` and finish-task. Hook-bypass denies and guards hold in every mode; editing `.ai/config.json` or `.ai/blueprint.json` asks.
- Manual test walk (`oversight.manualTest`, on by default): finish-task runs the manual test steps it can and reports what it saw, marking the steps that need a person.
- Extra review lenses chosen at setup (`agents.reviewLenses`: `agy`, `cloudflare`): setup checks they are installed, and the review runs them without asking again, reading the choice from the base tree only.
- Pick mode and `/mc-groundkeeper:add <piece>`: install only the pieces a repo needs (for example `entity-docs`: a guard that keeps `docs/database/` in step with the models, table docs and a sync test fitted to the repo). Blueprint field `pieces`; without it, the full setup as before.
- Acceptance criteria: each task starts by writing checkable criteria to `TASK.md` in the git dir; the review reports unmet ones, finish-task ticks each with its evidence under `## Acceptance criteria`, and `pr-check` fails on an unchecked one.
- Review fix threshold: each finding is scored likelihood × impact (1 to 10 each); under 15 it is `deferred` as a follow-up issue instead of fixed. CRITICAL, HIGH, security and access findings, impact 8 or more on personal data, payments or deletion, and unmet acceptance criteria are never deferred; from round 3 of a re-review only those are taken.
- address-review trusts the statuses and round of a review report posted on a PR/MR only when the repo's people or the user posted it; any other posted report is judged again from the code.
- Session orientation names only installed skills and files, and says when oversight is `auto`.
- Project website in `docs/index.html` (English and Polish), served by GitHub Pages.
- Existing-repo fit: `project.baseBranch` (PRs target `dev` or another branch, used by `make guard`, `pr-check` and `AGENTS.md`), `custom.rules` (project rules in the root `AGENTS.md`), `components[].conventions`, `custom.hooks` (the repo's own Claude Code hooks in the generated `.claude/settings.json`) and `custom.keep` (generated files the repo keeps its own version of, skipped instead of conflicting). Setup maps every section of an existing `AGENTS.md` / `CLAUDE.md` to its new place before approval.
- One session is the default way to use the kit: `claude --plugin-dir <a checkout>` loads it without installing anything, and the generated layer needs no plugin afterwards. The setup skill finds the kit from its own path when it is handed over as a file, and evolve-repo accepts a checkout the user names. Installing stays an option.

### Fixed

- A component guide in an existing repo no longer lists `make -C <path>` targets the component has no tool for.
- An orphan that was deleted from disk is dropped from the manifest instead of being reported as `orphan` on every later regeneration.
