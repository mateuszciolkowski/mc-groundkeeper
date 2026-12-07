# Contract: the files you write

The generator writes the agent layer: `.ai/`, the entry points, `agent.mk`, the agent-layer CI, `docs/` scaffolds, CODEOWNERS and templates. You write the stack part. Use the recipe for the stack when there is one; otherwise derive the same parts from this contract. Verification is the same either way. A contract row is out of scope only when an answer removed its subject: no DB means no migration or DB-docs row.

## Files

| File | Rule |
|---|---|
| Component `Makefile` (one per component) | Targets `setup dev lint typecheck test build check ci`. `ci` mirrors the component's CI job step for step and carries a comment saying so. Installs from the lockfile (frozen mode). |
| Root `Makefile` | First line `-include .ai/make/agent.mk`. `setup` installs everything `check` and CI need, including the configured linters and scanners; the agent-layer `ratchet` and `security-*` CI jobs run `make setup` first. A tool that make cannot install is named in `README.md` as a runner requirement. `setup` ends with `$(MAKE) hooks-install`. `check` = the stack gates + `guard` + `ratchet` (+ `security` when scanners were chosen). Shape: `recipes/README.md`. With `taskRunner.kind: other`, targets delegate to the existing runner (`lint: ; npm run lint`). |
| Destructive targets | DB reset or drop, and anything else that deletes data, refuse to run without `CONFIRM=yes`: `@test "$(CONFIRM)" = yes \|\| { echo "run with CONFIRM=yes" >&2; exit 1; }` |
| Tool configs | linter, formatter, typechecker, test runner, as the recipe gives them |
| Minimal slice + test | backend: a health endpoint and its test; frontend: one rendered page and its test. Not needed when the component already has running code with a test. |
| Component CI jobs | from the recipe's "CI component job", one per component and platform (`.github/workflows/<component>.yml`, `.gitlab/ci/<component>.yml`), hardened (see recipes/README.md) |
| `README.md` | what it is, plus setup in ≤ 5 commands |
| `docs/ARCHITECTURE.md` | the components and the data flow between them. No placeholder headings: a section with nothing to say is left out. |
| `.env.example` | every key the code reads, with dummy values; `.env` is gitignored |
| `.gitignore` | dependencies, build output, `.env*` except `.env.example`, tool caches, OS files, `.claude/settings.local.json` |
| `.editorconfig` | always |
| Runtime version files | `.python-version`, `.nvmrc`, `go.mod` toolchain, `.tool-versions`, as the stack needs |
| DB docs (DB + ORM only) | `docs/database/README.md` and one doc per table (the `database-docs` repo skill describes the format), plus the recipe's sync test wired into `make test`, plus a `guards.coChange` rule from the models path to `docs/database/` |
| Interview ADRs | see ai-layer.md |

In an existing repo, each of these that already exists is listed in the plan as "present, untouched", or changed through a diff the user approved. "Present" means it meets its row, and you checked: a data-model doc that misses tables or columns of the schema, or has no sync test, is "partial", and the plan lists what is missing and how it gets filled. Every file in this table is listed in the plan before approval.

## Prove each guard red once

A guard you have never seen fail is not verified. For each guard, make it fail, show the failing output, then restore the repo and show that it is clean (`git status`, the original content).

- **doc-guard:** this proof uses a path list, so no file changes. `--files` reads the rules from the index, so stage `.ai/guards.txt` first; it gets committed with the layer anyway. Run everything as one command, so the temp path survives:
  ```bash
  git add .ai/guards.txt && l="$(mktemp)" && printf '%s\n' '<path under a guarded glob>' > "$l" && {
    bash .ai/hooks/doc-guard.sh --files "$l"; echo "exit $? (expect 1)"
    printf '%s\n' '<its doc>' >> "$l"; bash .ai/hooks/doc-guard.sh --files "$l"; echo "exit $? (expect 0)"
    rm -f "$l"; }
  ```
  With no co-change rules, say so: there is nothing to prove. If the output says "no .ai/guards.txt found", the file is not staged.
- **DB-docs sync test:** rename a model column, or remove one column's line from its doc, then run the test. It fails and names the column. Restore the file.
- **Ratchet:** after capturing the baseline, inject one finding through the command itself. Do not edit any file for this, existing ones included, not even temporarily:
  ```bash
  bash .ai/hooks/ratchet.sh check <name> '<command>; echo "src/scratch.js:1:1: injected finding"'   # exit 1, names the line
  make ratchet                                                                                      # exit 0
  ```

## Gate

- **Greenfield:** run `make setup && make check` and paste the real output. Without an `origin/main`, use the fallback in SKILL.md step 8: `make check BASE=HEAD` after a first commit; with no commit yet, the stack gates, `make ratchet`, `doc-guard.sh --worktree` and `entrypoint-budget.sh`. If a step cannot run here (no network, no Docker), paste the failing command and its error, and verify everything after it that still can run. Never delete a manifest, or swap in a tool the user did not choose, to get green.
- **Existing repo:** run only the targets you added (`make guard`, `make ratchet`, new lint or type wrappers). Hand `make check` to the user; their full suite is theirs to run.
