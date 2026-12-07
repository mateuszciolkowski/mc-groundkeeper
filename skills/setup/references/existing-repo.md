# Existing repo

The kit adapts to the repo, not the other way round. Detect first. Keep what is there and make it the default. Add only what the user ticks.

## Detect (read-only)

| What | Where to look |
|---|---|
| Languages, components, layout | top-level dirs, manifests (`package.json`, `pyproject.toml`, `go.mod`, `Cargo.toml`, …), workspace files |
| Package manager | lockfile (`pnpm-lock.yaml`, `uv.lock`, `package-lock.json`, …) |
| Task runner and commands | `Makefile`, `justfile`, `Taskfile.yml`, `package.json` scripts |
| Test, lint, typecheck, format | scripts, tool configs (`eslint.config.*`, `ruff.toml`, `tsconfig.json`, `.golangci.yml`) |
| CI | `.github/workflows/`, `.gitlab-ci.yml` (which jobs, which commands) |
| Git hooks | `.husky/`, `.pre-commit-config.yaml`, `lefthook.yml`, `core.hooksPath` |
| DB / ORM | migrations dirs, ORM config, models |
| Docs and conventions | `README.md`, `AGENTS.md`, `CLAUDE.md`, `docs/`, `CONTRIBUTING.md`, commit history style |
| Owners | `CODEOWNERS`, `docs/CODEOWNERS`, `.github/CODEOWNERS`, `.gitlab/CODEOWNERS` if present |
| Base branch | the base of recent merged PRs/MRs, the branches CI triggers on, the contribution docs |
| Agent setup already there | `AGENTS.md`, `CLAUDE.md` (root and per component), `.claude/settings.json` hooks, existing ADRs |
| Current state of the gates | see "Running existing commands" below |

State the result in one line, then fill the table with these values as `detected` rows. Ask only about what detection left open.

## Running existing commands

Detection may run the repo's lint and typecheck commands to count today's findings. Before running one:
1. Read the body of the script or target first (the `package.json` script, the Makefile recipe).
2. Skip any command that fixes, formats, installs, generates or writes (`--fix`, `--write`, `format`, `install`, codegen). Report it as "not run: it writes".
3. Note `git status --porcelain` before the run and compare it after.
4. If anything changed: stop and tell the user which files changed. Do not revert their files yourself.

Never install dependencies or tools during detection. Missing tools go into the plan.

## Suggested additions

Derived from the analysis, each with its reason. The user ticks which ones go in; "accept all" is a valid answer.

- Lint or typecheck fails today → a ratchet entry per failing tool: the baseline freezes today's findings and only new ones fail.
- DB without docs → DB docs + sync test + co-change rule.
- API routes without contracts or docs → a co-change rule to the API doc.
- Hot spots (payments, auth, PII, admin) → area notes + guards.
- No `.env.example`, no `.editorconfig`, no runtime version file → add them.
- No CI for lint or tests → a component CI job.

## Changing existing files

- **Existing source and test files: zero changes.** Do not fix findings, reformat or migrate them.
- Existing `Makefile`, CI files, manifests, tool configs and `.gitignore`: show the exact diff in the plan, one file at a time, and apply it only after approval. Appending `-include .ai/make/agent.mk` to an existing Makefile is such a diff. With another task runner, add a new thin `Makefile` that delegates (`taskRunner.kind: other`).
- Existing CODEOWNERS (any of the four paths above): GitHub and GitLab read only one CODEOWNERS file, so a second one would either override the existing rules or be ignored. The generator skips its own and prints `skipped .github/CODEOWNERS (existing CODEOWNERS at <x>)`. In the plan, show the diff that appends the agent-layer owner block from the preview (`<draft>/preview/.github/CODEOWNERS` or `.gitlab/CODEOWNERS`) to the end of `<x>`, and apply it after approval.
- Generator conflicts: the generator never overwrites a pre-existing file. It writes `<file>.new` and exits 3, and you resolve each one with the user (see SKILL.md, "Conflicts").

## Existing entry points

A repo that already has `AGENTS.md` or `CLAUDE.md` holds rules somebody learned the hard way, usually in files longer than the budgets allow (root `AGENTS.md` 80 lines, a component `AGENTS.md` 40, any `CLAUDE.md` 20). The generated entry points replace those files, so every section needs a new home before approval. Read each file and put a table in the plan, `section | lands in`, with nothing left unassigned:

| Content | Lands in |
|---|---|
| A rule that holds for every task ("build the feature in both clients", "back up the database before a migration") | `custom.rules`, one line each, rendered first under "Rules that are easy to break" |
| A fact about one component (layering, runtime version, state pattern) | `components[].conventions` |
| How an area works, a flow, a trap | an area note in `docs/areas/` with `paths:`, shown when a matching file is edited |
| Architecture and layout | `docs/ARCHITECTURE.md` or the doc that already covers it: link it, do not copy it |
| The data model (a database with an ORM) | the `entity-docs` piece: `docs/database/` with one doc per table and the sync test. An existing data-model doc is not a reason to leave the piece out: compare it with the schema first and list the missing tables and columns in the plan. It keeps what the table docs do not cover (connection, migrations) and links to `docs/database/` |
| "A change to X updates doc Y" | `guards.coChange` |
| A decision and its reason | an ADR |
| Commands | Makefile targets, or `custom.makeTargets` |

Then take the generated version of each entry point (choice (a) in "Conflicts"). Keep the wording of a moved rule, and drop only what its new place already says. The old text stays in git history.

A file that only points elsewhere (an `AGENTS.md` holding the line `CLAUDE.md`, a symlink) has nothing to move.

## Existing Claude Code hooks

Hooks already in `.claude/settings.json` go into `custom.hooks` (`event`, `matcher`, `command`, optional `timeout`, and a `description` that `CLAUDE.md` lists). The generated file then carries them next to the kit's hooks, and regeneration never conflicts. The scripts they call stay where they are. Permissions the file already had are a merge the user approves (choice (c)).

## Files the repo keeps

When the user keeps their own version of a generated file (often `docs/README.md`), add its path to `custom.keep`. The generator reports it as `skipped` and never proposes it again. Without that, the file conflicts on every regeneration.

## Base branch

When PRs and MRs target a branch other than `main` (`dev`, `develop`, `trunk`), set `project.baseBranch`. `make guard` and `make pr-check` then diff against `origin/<baseBranch>`, and `AGENTS.md` says where branches start and where PRs go. Detect it, and confirm it with the user when the signals disagree.

## Existing ADRs

Keep them, with their numbering and file names. To make one visible to knowledge lookup, add the front matter (`paths`, `owner`, `status`, `date`) through an approved diff; the body stays as written. List them in the `docs/adr/README.md` index and set `Next free number` to continue their sequence.

## Ratchet capture

For each `ratchet` entry, after generation:

```bash
bash .ai/hooks/ratchet.sh update <name> '<command>' --allow-grow   # first capture only
make ratchet                                                          # passes against the new baseline
```

Use the exact `<name>` and command from `.ai/make/agent.mk` (`ratchet-update`). `--allow-grow` is for this first capture only. Later growth needs the `ratchet-approved` label on the PR/MR, and agents never regenerate a baseline to grow it.

## Gate and hand-off

Run only the new targets. Hand `make check` to the user with the exact command. The summary ends with: "Run `/mc-groundkeeper:audit` next for a read-only review of risks and what to fix first."
