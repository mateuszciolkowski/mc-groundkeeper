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

## Ratchet capture

For each `ratchet` entry, after generation:

```bash
bash .ai/hooks/ratchet.sh update <name> '<command>' --allow-grow   # first capture only
make ratchet                                                          # passes against the new baseline
```

Use the exact `<name>` and command from `.ai/make/agent.mk` (`ratchet-update`). `--allow-grow` is for this first capture only. Later growth needs the `ratchet-approved` label on the PR/MR, and agents never regenerate a baseline to grow it.

## Gate and hand-off

Run only the new targets. Hand `make check` to the user with the exact command. The summary ends with: "Run `/mc-groundkeeper:audit` next for a read-only review of risks and what to fix first."
