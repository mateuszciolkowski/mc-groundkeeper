# AI-native repo kit — design

Working name: `ai-native-repo` (final name open). Date: 2026-12-05. Status: draft for approval.

## 1. Intent

An open-source Claude Code plugin that turns a new or existing repository into an
environment where coding agents work effectively, safely and on autopilot — and where
the repository gets *smarter the longer people and agents work in it*.

Two things make it different from a scaffolder:

1. **The repo guards itself.** Docs, product rules and decisions cannot silently drift
   from code: agent changes are blocked until the matching docs are updated.
2. **The repo accumulates knowledge.** Every decision, every fixed bug and every
   area's quirks are captured as small, path-linked entries that are automatically put
   in front of the agent the next time it touches that code.

Primary user: a developer/team using Claude Code. Secondary: the same repo must work
for any agent (Codex, Cursor, Gemini, …) and for humans.

Starting point: the author's existing `mc-infra` skill (interview → approved plan →
generated infrastructure contract, `.ai/` layer, ADRs, `PRODUCT.md`, DB-docs sync
test). This project generalises, hardens and packages it.

## 2. Goals

- One plugin, installed in Claude Code, where Claude runs the conversation.
- Two modes: **new repo** (greenfield) and **existing repo** (overlay).
- Deep interview: stack, architecture shape, security, CI package, AI layer — with
  domain-driven proposals (Brief mode) or slot-by-slot questions (Interview mode).
- Human-in-the-loop at setup: every decision visible and approved before files appear.
- Full agent layer generated: `AGENTS.md`/`CLAUDE.md`, `.ai/` workspace, Claude hooks,
  repo skills, ADR system, knowledge system, `PRODUCT.md` (product + style guide),
  PR/MR templates, folder structure, Makefile with safety gates, CI for GitHub and GitLab.
- Doc-freshness guards that block agents.
- Autopilot-friendly daily work: no interruptions; decisions recorded as ADRs as they happen,
  presented in the PR; PR description generated with manual test steps.
- Existing repo keeps working exactly as before.
- Publishable on GitHub as a polished open-source project.

## 3. Non-goals (v1)

- Deploy / CD of any kind.
- A standalone app or GUI. (Architecture keeps the door open, see §5.)
- Platforms other than GitHub and GitLab.
- Changing application code in existing-repo mode.
- Blocking humans hard: humans can always consciously bypass a guard, leaving a trace.

## 4. Anti-goals (failure even if it "works")

- Guards that are red on day one in an existing repo, so the agent is stuck on
  someone else's debt.
- A generated agent layer that rots: hooks/skills that nobody updates, docs nobody reads.
- Decisions forced through constant interruptions (kills autopilot).
- Anything copied from the reference repositories' content (see §11).
- A tool that silently overwrites user files.

## 5. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Everything from templates (fixed stack list) | Deterministic and testable, but excludes every stack we did not template — bad for open source |
| B | Everything written by the agent from a contract (today's `mc-infra`) | Any stack, but output differs every run; the core agent layer would be rewritten each time and is untestable |
| **C (chosen)** | **Hybrid** | Stack-agnostic layer from a deterministic generator; stack-specific files by the agent following a contract plus curated recipes |

Chosen: **C**, picked by the user. Rationale: the unique value (self-guarding,
knowledge-accumulating layer) is identical for every repo, so it must be generated
deterministically and tested in the project's own CI. Stack-specific parts (Makefile
bodies, linter configs, minimal slice) vary too much to template exhaustively; the agent
writes them, guided by recipes for popular stacks and verified by the same contract
(`make check` green).

Also decided: **plugin first, app maybe later.** The conversation produces one approved
file, `.ai/blueprint.json`; the generator consumes it. A future app would be a second
front-end filling the same file from presets — nothing rewritten.

## 6. Architecture

```
Claude Code plugin
 ├─ skill: setup (interview, modes, HITL)  ──writes──▶ .ai/blueprint.json  (approved decisions)
 │                                                          │
 │                                     ┌────────────────────┴───────────────────┐
 │                                     ▼                                        ▼
 │                       generator (deterministic)                agent + recipes (stack-specific)
 │                       stack-agnostic layer                     Makefile bodies, tool configs,
 │                       from templates                           minimal slice, per contract
 │                                     └──────────────┬─────────────────────────┘
 │                                                    ▼
 │                                   verification: make check (+ guards prove red once)
 └─ skill: audit (existing repos, any time later)
```

### 6.1 The blueprint (`.ai/blueprint.json`)

Single source of truth of setup decisions, committed. Contains: mode, project name +
one-line purpose, components (name, path, language, framework, package manager, DB/ORM,
test/lint/typecheck tools, security scanners), task runner, CI platform(s) + package +
custom items, AI-layer options, guard rules, knowledge options, `PRODUCT.md` seed answers,
versions of the kit and of the blueprint schema. Has a JSON Schema shipped with the
plugin; the generator validates it. Re-running setup later edits the blueprint and
re-applies (evolution, not one-shot).

### 6.2 Generator

- Node.js ≥ 18, zero runtime dependencies (Node is guaranteed wherever Claude Code runs).
- `generate --blueprint .ai/blueprint.json [--dry-run]`: renders templates selected by the
  blueprint. `--dry-run` prints the file plan (create / update / skip / conflict).
- **Never overwrites user changes.** It keeps `.ai/manifest.json` with the hash of every
  file it wrote. On re-run: unchanged-since-generated → update; user-modified → report
  conflict and write `<file>.new` side-by-side; pre-existing user file (existing-repo
  mode) → never touched, only proposed as a diff for approval.
- Idempotent: second run with same blueprint = no changes.
- Tested in the project's CI with golden snapshots per representative blueprint.

### 6.3 Stack-specific part (agent + recipes)

Infrastructure contract inherited from `mc-infra` (Makefile vocabulary `setup dev lint
typecheck test build check ci`, `make ci` mirrors CI step for step, lockfile committed,
`.env.example`, minimal working slice + test, single migration head guard, runtime
version files, `.editorconfig`). Recipes: one markdown file per stack (initial set: Python
+ uv, TypeScript + pnpm/Vite/React, Node backend, Go). Each recipe gives Makefile bodies,
tool configs, ratchet commands (§7.4) and the DB-docs sync-test shape. No recipe → agent
derives from the contract; verification is identical.

## 7. What lands in the target repo

All generated artifacts are in English regardless of conversation language.

### 7.1 Agent entry points

- `AGENTS.md` — the tool-agnostic baseline (status, commands, conventions,
  rules-easy-to-break, reading order, knowledge index pointer, open questions). Built
  from the `mc-infra` content template; no placeholder headings.
- `CLAUDE.md` — imports `AGENTS.md` (`@AGENTS.md`) plus Claude-specific notes (hooks,
  skills). Claude Code is first-class.
- **Per-component entry points:** every component root (e.g. `backend/`, `frontend/`) gets
  its own `AGENTS.md` + `CLAUDE.md` (`@AGENTS.md`), loaded by Claude Code only when working
  there: purpose of the component, its commands, its conventions, its guards, pointer to its
  knowledge. Nothing repeated from the root file.
- **Lean by rule:** fewer, concrete facts beat long files. Budgets enforced by a test and by
  `make guard`: root `AGENTS.md` ≤ 80 lines, component `AGENTS.md` ≤ 40 lines, `CLAUDE.md`
  ≤ 20 lines. Detail lives in `docs/` and is reached via links and the knowledge index, not
  pasted into entry points.
- Thin adapters for other agents only when chosen (e.g. `GEMINI.md` pointer,
  `.cursor/rules` pointer). Adapters point, never copy.

### 7.1a `docs/` layout

```
docs/
├── README.md            map of docs/ — one line per folder
├── ARCHITECTURE.md      components + data flow
├── open-questions.md    what we don't know yet (below)
├── adr/                 decisions
├── lessons/             fixed bugs → lessons
├── areas/               per-area notes
├── audit/               audit reports (when run)
├── database/            entity/column meaning + sync test (DB + ORM only)
└── <custom docs>        from blueprint.custom.docs (e.g. contracts/)
```

### 7.1b Open questions (`docs/open-questions.md`)

One file, one entry per unknown, so it is always visible what still has to be found out:

```
## OQ-3 — <short question>
Status: open | resolved → ADR NNNN
What we don't know: …
Why it matters: …
How to find out: who to ask / what to measure / what to try
Current interim decision: what the code does now and why (marked in code with
  TODO(OQ-3) at every place that depends on it)
```

Seeded by `setup` from interview answers marked unknown; agents add entries when they hit
an unknown and must pick an interim path (autopilot: decide, record, continue). Resolving
an entry → write an ADR, set `Status: resolved → ADR NNNN`, remove the `TODO(OQ-N)`
markers. `session-start` shows the count of open questions; `finish-task` lists questions
opened or resolved in the PR/MR.

### 7.2 `.ai/` workspace (source of truth for agent tooling)

```
.ai/
├── blueprint.json      approved setup decisions
├── manifest.json       generator hashes
├── config.json         artifact map + reading order
├── guards.txt          doc-freshness rules (§7.5)
├── baseline/           ratchet baselines (§7.4)
├── skills/             repo skills (source)
└── hooks/              hook scripts (source)
```

`.claude/settings.json` (committed) registers hooks; `.claude/skills/*` symlink to
`.ai/skills/*`; `settings.local.json` gitignored.

### 7.3 Makefile with safety gates

Contract targets per component plus root delegation, and layer targets:
`guard` (doc-freshness), `ratchet` (no new violations), `security` (deps / secrets /
code, only for chosen scanners), `knowledge` (rebuild index), `pr-check`, `help`.
`check` = lint + typecheck + test + build + guard + ratchet (+ security when chosen).
Destructive targets (DB reset etc.) require explicit confirmation variable.

### 7.4 Ratchet (existing repos, also usable in new ones)

Problem: new gates on a repo with existing debt are red on day one.
Mechanism: each ratcheted check is a command that prints one violation per line
(recipes provide it, e.g. linter concise output). Output is normalised (line numbers
stripped → `file:rule:message`) and compared with `.ai/baseline/<check>.txt`.
New lines → fail. Lines gone → baseline shrinks (`make ratchet-update` writes it; CI
fails if the baseline would *grow*). Count may only go down. In greenfield repos the
baseline is empty, so ratchet ≡ strict gate.

### 7.5 Doc-freshness guards (block the agent)

Rules in `.ai/guards.txt`, one per line, two kinds:

1. **Sync test** — structural, lives in the test suite, so `make check` catches everyone.
   Canonical: every DB table/column documented in `docs/database/` (shape per ORM from
   recipes). Proven red once at setup.
2. **Co-change** — `glob -> doc`: a diff touching the glob must also touch the doc,
   e.g. `frontend/src/** -> PRODUCT.md`, `backend/app/api/** -> docs/contracts/`.
   Override: commit trailer `Docs-Unchanged: <reason>` (stays in history). **Agents may
   use it** (user decision), but the reason must be substantive: it names what changed in
   the code and why the doc is still accurate. The script rejects empty/generic reasons
   (minimum length, deny-list such as `n/a`, `no change`, `trivial`). Skills and the guard
   message state plainly: the override is for changes that truly do not affect the doc,
   never a way to skip an update. Every override is listed by `finish-task` in the PR/MR
   section "Guard overrides — to accept", next to decisions, so a human reviews it at merge.

One script (`.ai/hooks/doc-guard.sh`, POSIX bash + git, no other runtime) evaluates the
rules against staged changes or a commit range. Wired:

- Claude Code: `PreToolUse` on `git commit` → blocks with a precise message (which doc,
  why); `Stop` → blocks ending the turn with uncommitted doc debt.
- Any agent / human: same script in the git `pre-commit` hook (installed by `make setup`)
  and in CI (`make guard` over the PR range).

### 7.6 `PRODUCT.md` (product + style guide)

Sections: Platform, Users, Scope, Non-goals, and **Look & feel** (tone, colours/tokens,
typography, component rules, explicit "never do" list). Seeded from the interview, never
invented. Guarded by a co-change rule on UI paths; a repo skill (`product-guard`) checks
UI changes against it during work.

### 7.7 Knowledge system

Three entry types, markdown with front matter `paths:` (globs) and `status`:

| Type | Location | Content |
|---|---|---|
| Decision (ADR) | `docs/adr/NNNN-*.md` | Context / Decision / Alternative / Consequences incl. guardrail |
| Lesson | `docs/lessons/NNNN-*.md` | Symptom / Root cause / Fix / How to detect next time |
| Area note | `docs/areas/<area>.md` | How it works / what is fragile / where to look |

- `make knowledge` builds `.ai/knowledge-index.txt` (path glob → entries).
- Claude Code `PreToolUse` on `Edit|Write`: when the agent first touches a file in a
  session, the hook injects the matching entries ("this area: ADR 0007, 2 lessons —
  read before changing"). Deduplicated per session.
- Other agents: `AGENTS.md` points to the index with the instruction to consult it.
- Capture skills: `capture-decision` (ADR, status `accepted`, presented in the PR), `capture-lesson` (agent's
  own judgment after a fix; **not blocking**; `Stop` hook may remind after a `fix:`
  commit), area notes updated by `finish-task` when it learned something.

### 7.8 Decisions flow (HITL without interrupting autopilot)

User decision (2026-12-05, after research): no formal proposed → accepted gate.

- During work: agent commits continuously (small conventional commits), consults accepted
  ADRs for the paths it touches, and writes a new ADR (`status: accepted`) the moment a
  decision is made; on conflict with an existing ADR it writes a superseding ADR. Never asks
  mid-task.
- **Push and opening a PR/MR always require an explicit user confirmation, every time**
  (`permissions.ask` + `push-guard` hook, §15). After confirmation `finish-task` pushes and
  opens the PR/MR via `gh` / `glab` (if the CLI is missing or unauthenticated, it prints the
  description and the exact command instead).
- At the end: `finish-task` fills the PR/MR description: problem, solution, **manual test
  steps** in plain language, assumptions made without asking, duplicates checked, new
  dependencies, **decisions made** (every ADR written/superseded, one line each), guard
  overrides, knowledge added. The human reads and objects in review if needed.
- PR check `pr-check`: required headings present; every ADR added in the range is listed;
  every `Docs-Unchanged` override is listed; dependency changes are listed.

### 7.9 PR/MR templates and CI

- `.github/pull_request_template.md` and `.gitlab/merge_request_templates/Default.md` —
  same sections as `finish-task` output.
- CI logic lives in `make ci` + portable scripts; `.github/workflows/*` and
  `.gitlab-ci.yml` are thin wrappers (path filters per component, cache keyed on lockfile,
  concurrency/cancel-in-progress).
- Packages, chosen in the interview:

| Package | Contents |
|---|---|
| Minimal | lint, typecheck, test, build per component |
| **Standard (default)** | Minimal + security (deps, secrets, SAST) + guard + ratchet + commit/PR-format check + decisions check |
| Full | Standard + dependency update bot (Renovate/Dependabot), release + changelog, container image build |
| Custom | every item as a checklist; agent explains value and cost of each |

### 7.10 Claude Code hooks (summary)

| Event | Hook | Effect |
|---|---|---|
| SessionStart | `session-start.sh` | ≤10 lines: status, reading order, open questions count, capture directive |
| PreToolUse Edit/Write | `knowledge-inject.sh` | relevant knowledge for the file |
| PreToolUse Bash(git commit) | `doc-guard.sh` | block on doc debt |
| PostToolUse Bash (dep change) | `dependency-scan.sh` | run chosen scanner (same command as `make security-deps`) |
| Stop | `stop-check.sh` | doc debt → block; remind `finish-task`; lesson nudge after `fix:` |

### 7.11 Repo skills installed into the target repo

`capture-decision`, `capture-lesson`, `finish-task`, `product-guard`, `audit-repo`,
`database-docs` (only with DB + ORM), `evolve-repo` (re-run setup decisions, regenerate).
All written and tested with the `superpowers:writing-skills` discipline (pressure
scenarios / evals before shipping).

## 8. Plugin and its skills

- Plugin manifest + marketplace entry so users install with
  `/plugin marketplace add <owner>/<repo>` and `/plugin install`.
- Commands: `/<name>:setup` (new or existing, auto-detected and confirmed),
  `/<name>:audit`, `/<name>:evolve`.
- Skill `setup` — evolution of `mc-infra`:
  - Step 0 read the ground (empty / repo with code / already set up → evolve).
  - Mode pick: Interview vs Brief.
  - Rounds: 1 Shape · 2 Per component stack · 3 Shared infra + CI platform/package ·
    4 **Security** (secret scanning, dependency scanning, SAST, auth model notes, threat
    hot spots → become guards/area notes) · 5 Conventions + AI layer (guards, knowledge,
    `PRODUCT.md` incl. look & feel, adapters for other agents).
  - Output: blueprint table (`slot | pick | why | confidence`) + file plan; explicit approval.
  - Every major decision → ADR (`accepted`, because approved live).
  - Then: generator → agent stack part → verification → summary.
  - Existing-repo mode additionally: no app code changes, existing Makefile/CI only
    extended via approved diffs, ratchet baselines captured, and the final message tells
    the user to run `/<name>:audit`.
- Skill `audit` — read-only review producing `docs/audit/YYYY-MM-DD.md`: critical places,
  risks, what to fix first, suggested guards/area notes. Also ships into the repo
  (`audit-repo`) so other agents can run it.
- Intuitiveness is a requirement: `AskUserQuestion` with recommended option first, plain
  language, "you pick — recommend and justify" option everywhere, no jargon without a
  one-line explanation.

### 8.1 Opinionated, but the user always wins

- **Strong suggestions:** every slot comes with a recommended pick and a one-line why
  (recommended option first). The kit pushes good defaults hard — Standard CI package,
  guards on, knowledge system on.
- **User wins:** whatever the user asks for concretely is built that way, even if it is not
  in any menu. Every menu has "Other / custom". The blueprint has first-class `custom`
  entries: extra guard rules, extra make targets, extra CI steps, extra docs, extra repo
  skills, alternative tools. The generator renders custom entries through generic
  templates; the agent writes what no template covers, verified by the same contract.
- **Declining is allowed:** any non-contract element can be turned off; the plan lists what
  was removed and by which answer. Contract rows can only be dropped by an explicit user
  answer, never by the agent's convenience.
- **Existing repo — detection first, adapt to what is there:** before proposing anything,
  the agent reads the code and its tooling. Existing tools, conventions, folder layout,
  task runner, CI and docs are kept and become the defaults of the proposal (the kit adapts
  to the repo, not the other way round). What the analysis finds worth adding (e.g. a DB
  without docs → DB-docs + sync test; an API without contracts → co-change rule; hot spots
  → area notes and guards) is presented as a **suggested additions** list with reasons, and
  the user ticks what goes in.

## 9. The open-source project itself

```
.claude-plugin/          plugin.json, marketplace.json
commands/                setup.md, audit.md, evolve.md
skills/                  setup/, audit/ (plugin-side skills, with references/)
generator/               cli.mjs, lib/, schema/blueprint.schema.json
templates/               stack-agnostic layer (files rendered by generator)
recipes/                 per-stack markdown recipes
tests/                   generator snapshot tests, bash tests for guard/ratchet/knowledge scripts
examples/                example blueprints + generated output
docs/                    user docs, architecture, adr/ (dogfooding)
README.md  LICENSE  CONTRIBUTING.md  CHANGELOG.md  SECURITY.md
.github/                 workflows (project CI), issue + PR templates
```

The project dogfoods its own layer (AGENTS.md, guards, knowledge, ADRs). License: MIT
(builder's call, user may change). Project docs in English.

## 10. Constraints

- Generated guard/hook scripts: POSIX bash + git only, so they run for any agent and in
  any CI image. Generator: Node ≥ 18, no dependencies.
- Generator never overwrites user modifications (§6.2).
- Existing-repo mode: zero changes to application code; existing gates untouched unless
  an approved diff.
- Every guard is proven red once during setup before it is called a guard.
- No file is created before the blueprint is approved.

## 11. Privacy constraint (hard)

The reference repositories (two private projects) were consulted **only for structure and
mechanisms** (layering of `.ai/`, hook kinds, ADR/DB-docs mechanism, Makefile target
vocabulary). No names, domain terms, data, decisions, docs content, or file contents from
them may appear anywhere in this project — code, templates, examples, tests, docs, commit
messages. Examples use a neutral fictional domain.

## 15. Evidence-based amendments (research, 2026-12-05)

Source: `reports/Dobre praktyki repo dla agentów AI.md` (6 research streams, official docs,
studies, security advisories; not committed). These amendments override earlier sections
where they conflict.

**Entry points (high confidence).** Interview collects only facts not inferable from code
(commands, traps, legacy not to copy, decisions living outside the repo); entry points do
not describe architecture or folder layout (that stays in `docs/ARCHITECTURE.md` for
humans). Repo-analysis output goes into entry points only after human confirmation
(LLM-generated context files measurably add ~20% cost with no gain). Root `AGENTS.md`
carries a short index of component entry files (Codex does not load files below cwd;
Claude loads them lazily). Combined `AGENTS.md` chain ≤ 32 KiB (Codex limit). Entry-point
lint warns on ALL-CAPS/IMPORTANT emphasis, style rules a linter already enforces, and
procedures that belong in skills. Budgets are justified by token cost.

**Hooks and settings (high).** All enforcing hooks are `type: "command"`; paths via
`${CLAUDE_PROJECT_DIR}`; hooks are copied into `.ai/`, never referenced from the plugin.
Hooks are minimal and side-effect-free (they run without a trust dialog in `claude -p`/CI).
Generated `.claude/settings.json` never contains `enableAllProjectMcpServers`,
`enabledMcpjsonServers`, `env`, `apiKeyHelper` or bypass modes; no committed `.mcp.json`
by default. Permissions: `ask` for `Bash(git push *)`, `Bash(gh pr create *)`,
`Bash(glab mr create *)` and edits of CI configs (package installs are not gated — autopilot;
compensated by dependency scan + `## New dependencies` in the PR, builder's call); `deny` for
`Read(./.env*)`, `Read(./secrets/**)`, `Read(./**/*.pem)`. Prefix rules miss
`git -C . push`, absolute paths and `bash -c`, so a PreToolUse `push-guard` hook splits
compound commands and returns `permissionDecision: "ask"` for push/PR creation, and returns
deny for `--no-verify`, `-n` on commit, `SKIP=` and `core.hooksPath` changes.

**Enforcement is CI (high).** Local hooks are fast feedback; the authority is the same
`make check`/agent-layer jobs as **required checks with branch protection** (setup tells the
user how to enable it). CI wrappers never use `continue-on-error`.

**Ratchet hardening (medium).** Baselines are TSV, one sorted line per file+rule. Shrinking
is automatic; growth or new entries fail CI unless the PR/MR carries the label
`ratchet-approved` set by a human. Agents never regenerate baselines to grow them. Extra
ratchet on suppression count in the diff (`noqa`, `type: ignore`, `@ts-ignore`,
`eslint-disable`, `nolint`); deletion of test files is reported in the PR and in CI summary.

**Repo-content integrity (high/medium).** A `unicode-guard` check (hook + CI) fails on
invisible/bidi characters (U+E0000–E007F tags, zero-width, bidi overrides) in entry points,
`.claude/`, `.ai/`, `docs/` knowledge, ADRs and open questions. `CODEOWNERS`
(`.github/CODEOWNERS` / `.gitlab/CODEOWNERS`) covers entry points, `.claude/`, `.ai/`
(hooks, baselines, guards), knowledge dirs and CI files; owner asked in the interview.

**Overrides (low — no empirical data).** `Docs-Unchanged` reasons are counted and listed in
CI summary and PR; setup proposes narrow co-change rules (API, schema, CLI, env) rather
than broad globs, and prefers "generated doc is current" checks where a generator exists.

**Knowledge (medium).** Keep the PreToolUse injection (works for Claude, mirrors to Codex
hooks, dedups per session) but inject only titles + paths, capped well under the 10 000-char
`additionalContext` limit. Entries carry `date` and `owner` so they can be retired. ADR rule
in `AGENTS.md`: ADRs are binding; on conflict write a superseding ADR (and present it in the
PR) instead of silently breaking one; never rewrite an existing ADR's decision. Open questions get a CI
consistency check: every `TODO(OQ-N)` has an entry and every open entry has a marker or is
marked global.

**PR/MR (medium).** Template adds "Assumptions made without asking" and "Duplicates /
related PRs checked". `AGENTS.md` rule: run `make check` before proposing a PR and keep PRs
small (each failing CI check lowers merge odds ~15%).

**CI hardening (high for GitHub, low for GitLab).** GitHub: top-level
`permissions: contents: read`, actions pinned by SHA, `pull_request` never
`pull_request_target`, no `${{ github.event.* }}` inside `run:`. GitLab wrapper is marked
less verified; protected variables, fork MR pipelines and `CI_JOB_TOKEN` scope are researched
before release.

**Cross-agent skills (high).** Skills are exposed to Codex/Gemini via `.agents/skills/*`
symlinks to `.ai/skills/*` (Agent Skills open standard); skill front matter limited to
agentskills.io fields (`name`, `description`). Gemini adapter = `.gemini/settings.json` with
`context.fileName: ["AGENTS.md"]` instead of a `GEMINI.md` copy.

**Plugin packaging (high).** No CLAUDE.md at plugin root; skills < 500 lines;
`claude plugin validate --strict` in the project's CI; install via
`claude plugin marketplace add` + `claude plugin install <plugin>@<marketplace>`.

**Audit (low).** `audit-repo` includes an agent-readiness checklist (lint, tests, CI,
required checks, CODEOWNERS, templates, devcontainer).

## 12. Builder's calls already made (review these)

- `mc-infra` (the author's own skill, given as the starting point) may be read and ported.
  Before copying anything, scan it for leakage per §11.
- "Application code" in existing-repo mode = existing source and test files. New files
  (docs, `.ai/`, hooks, a new sync-test file) may be added. Changes to existing files
  (Makefile, CI, dependency manifests, tool configs) only as approved diffs.
- Make is the human-facing interface. Hooks and CI call `.ai/hooks/*.sh` scripts directly;
  make targets are thin wrappers. A repo using another runner gets a small Makefile that
  delegates to it.
- bash is required; on Windows Git Bash satisfies it. Documented, and `setup` detects it.

## 13. Left to the builder

- Template rendering approach (tiny built-in renderer is fine).
- Exact blueprint schema fields beyond §6.1.
- Normalisation details of ratchet output per recipe.
- Session dedup storage for knowledge injection (temp file keyed by session id).
- Wording of skills, provided they pass writing-skills-style evals.
- Ordering of implementation tasks.

## 14. Open questions

- Final project name (affects plugin namespace and commands).
- License confirmation (MIT assumed).
