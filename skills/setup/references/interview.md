# Interview

## Asking

- Use `AskUserQuestion` with at most 4 questions per call and 2–4 options per question. The tool adds "Other" itself. A round can take several calls; never drop a slot to fit a call.
- Each question offers **3 options at most, with the recommended one first**, plus a 4th: **"You pick — recommend and justify"**. Every option has a one-line description in plain language with its trade-off. When a term may be unfamiliar ("SAST", "ratchet", "CODEOWNERS"), explain it in one line.
- Free-text answers (name, purpose, owners, the Brief itself, traps) are asked in prose in your reply, not through the tool. Put them right before the round's tool call.
- When the user takes "You pick", the plan row shows your pick with a one-line why and confidence `guess`.
- When an answer opens a fork you did not plan for, ask a follow-up instead of guessing.
- One round per turn. Round 2 repeats **per component**. Rounds 5 and 6 may share a turn when round 5 is short.
- If no question tool is available, post the round as a numbered list and end your turn. Write no files.
- A user who answers "you decide" for a whole round gets that round as a Brief-style table.

## Brief mode

1. If the request already describes the product, do not ask for the description again. Ask only for what is missing and environmental: owners, platform, constraints such as languages the team knows or existing infrastructure.
2. Derive the shape from the domain, not from fashion, and tie every `derived` row to something the user wrote. For example, "members borrow books with due dates" leads to a DB with a loans table and an open question about the loan period. Default layout: flat component directories at the root (`backend/`, `frontend/`); add a nesting group such as `apps/` only on request.
3. Present a single table, `slot | pick | why | confidence`:
   - `stated`: the user said it.
   - `detected`: found in the repo.
   - `derived`: forced by the description.
   - `guess`: a defensible default; name the rejected alternative in the why.
4. Facts that cannot be derived, such as the GitHub org or a database to reuse, go into an **open questions** list under the table. Do not make them guess rows.
5. Accepting the table is the approval. Every `guess` row that survives counts as the user's decision.

## Rounds and menus

Recommended option first. These menus are not exhaustive: for a stack that is not listed, look up its conventions and say in the plan which picks came from docs.

**Round 1 — Shape.**
- Name and one-line purpose (prose).
- Owners: GitHub/GitLab handles or teams for `CODEOWNERS`, at least one (prose).
- Components: frontend · backend/API · worker · e2e · shared package · other.
- Layout: single component at `.`, or flat directories.

**Round 2 — Per component.**
- Language and runtime version · framework · package manager.
- DB engine and ORM/migrations (ask about the migration tool separately).
- Test runner · linter · formatter · typechecker.
- Recipes in `<plugin-root>/recipes/` give defaults for Python+uv, TypeScript+pnpm+Vite+React, Node backend and Go.

**Round 3 — Shared infra.**
- Task runner: make (recommended), or keep the existing runner, which gets a thin Makefile delegating to it (`taskRunner.kind: other`).
- Platforms: GitHub · GitLab · both.
- Base branch: the branch PRs/MRs target. `main` (recommended for a new repo); in an existing repo, the detected one (`project.baseBranch`).
- With GitLab: the image for the tool-running CI jobs (`ci.gitlabImage`, see blueprint.md). Recommend the recipe's image for one stack. For several stacks, propose an image that covers all of them.
- CI package:

| Package | Jobs | Value | Cost |
|---|---|---|---|
| Minimal | lint, typecheck, test, build | the basic gate | no agent-layer checks in CI |
| **Standard** (recommended) | Minimal + security-deps, security-secrets, security-code, guard, ratchet, commit-format, pr-check | the agent-layer rules are enforced by CI, not only locally | scanners must be installed on the runner; a few extra minutes per PR |
| Full | Standard + deps-bot, release, container-image | dependency update PRs, tagged releases, image build | more PR noise, more to maintain |
| Custom | a checklist of the items above | only what you want | each item: value/cost as in its row |

For Custom, show every item as a checklist line with its value and cost, for example "ratchet — existing findings may not grow; needs a lint command that prints `path:line: message`".

No deploy or CD: say it is out of scope if asked.

**Round 4 — Security.**
- Dependency scanner (`pip-audit`, `npm-audit`, `pnpm-audit`, `govulncheck`, `cargo-audit`, `bundler-audit`).
- Secret scanner (`gitleaks`, `trufflehog`).
- Code scanner, SAST (static analysis looking for bug patterns) (`semgrep`).
- Any other tool: its full command.
- Auth model notes: who logs in and how; what is public (prose). These become an area note.
- Threat hot spots: payments, PII, admin actions, file upload. Each becomes an area note, plus a co-change guard when a doc must follow the code.

**Round 5 — Conventions and AI layer.**
- Co-change guards, rules that a change to these files must update that doc. Propose narrow ones from the detected structure: API routes → API doc, schema/models → `docs/database/`, CLI → usage doc, env → `.env.example`. Avoid broad globs.
- Knowledge layer (ADRs, lessons, area notes, injected on file access): on (recommended).
- `PRODUCT.md`: yes (recommended for user-facing apps), covering platform, users, scope, non-goals, and look & feel (tone, tokens, typography, components, never-do). The user may decline it.
- Adapters for other agents: none · gemini · cursor.
- Review skills in the repo: both (Recommended) · review only · address-review only · none. `review` is the code-review skill: several independent reviewers look at local changes or a PR/MR and one verified report comes out. `address-review` is the skill that walks you through review feedback (that report or PR/MR comments): it checks each point, fixes what is real, and leaves the decisions that matter for you to make together at the end. Either one works without the other.
- Extra review lenses (ask only when review is chosen, as a multi-select): none (Recommended) · agy · Cloudflare. **agy** adds a Gemini reviewer through the Antigravity CLI; it sends the diff and the files it reads to Google. **Cloudflare** adds Cloudflare's security audit; it runs a separate Claude session billed to you, capped at 10 USD per review. Chosen lenses run in every review without asking again; setup checks that they are installed and tells you what is missing.

**Round 6 — Human in the loop.**
- Remote actions (`oversight.remote`):
  - **Ask every time** (Recommended): push, opening a PR/MR, posting comments or reviews and merging wait for your "push" after you have seen the hand-off. Nothing leaves your machine without you. Cost: one reply per task.
  - **Autonomous**: the agent pushes, opens, posts and merges on its own; guards, the ratchet and CI still apply, hook bypasses are still denied. For sandboxes and trusted bots. Cost: no human checkpoint at all.
- Manual test walk before hand-off (`oversight.manualTest`): on (Recommended): at the end of every task the agent writes manual test steps, runs every one it can (commands, requests, the app) and reports what it saw, so everything the PR/MR describes has been tried; you get the steps only a person can do. Off: the steps are written but not walked. Cost of on: a few minutes per task.
- Facts no code reveals:
  - commands the team runs that are not in any script;
  - traps, things that look safe but break;
  - legacy code not to copy;
  - decisions that were made outside the repo;
  - unknowns.

## Where answers land

| Answer | Lands in |
|---|---|
| Stack, tools, CI, platforms, owners | the blueprint (blueprint.md) |
| Extra commands the team runs | `custom.makeTargets`, listed in `AGENTS.md` Commands |
| A tool not in any menu | its full command (`tools.*`, `security.*`), or `custom.makeTargets` + `custom.ciSteps` |
| Traps, legacy not to copy | area notes in `docs/areas/` with `paths:`, surfaced by knowledge lookup |
| A rule that holds for every task | `custom.rules` |
| A fact about one component that no config reveals | `components[].conventions` |
| Claude Code hooks the repo already has | `custom.hooks` |
| A generated file the user keeps their own version of | `custom.keep` |
| The branch PRs/MRs target | `project.baseBranch` |
| Decisions made outside the repo; decisions taken in this interview | ADRs, `status: accepted` (ai-layer.md) |
| "We don't know yet" | `openQuestions` (question, why, howToFind, interim) |
| Auth notes, hot spots | area notes, plus `guards.coChange` where a doc must follow |
| Product, look & feel | `product` |
| Review skills | `agents.skills` |
| Extra review lenses | `agents.reviewLenses` |
| Human in the loop, manual test walk | `oversight.remote`, `oversight.manualTest` |

Do not hand-edit generated entry points to add facts. Put the facts where the table says. Editing a generated file makes it conflict on every regeneration.
