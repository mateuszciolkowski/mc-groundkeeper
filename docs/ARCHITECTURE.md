# Architecture

How the kit is built. Decisions behind it: [`adr/`](adr/README.md).

## Flow

```
/mc-groundkeeper:setup ──interview──▶ .ai/blueprint.json (approved)
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 ▼                                               ▼
   generator/cli.mjs (deterministic)               agent + recipes/<stack>.md
   renders templates/ → agent layer                component Makefiles, tool configs,
   (.ai/, entry points, hooks, skills, CI)         minimal slice, component CI
                 └───────────────────────┬───────────────────────┘
                                         ▼
                        make check green, every guard proven red once

/mc-groundkeeper:add     one piece (pieces in the blueprint), fitted to the repo; setup in Pick mode or evolve
/mc-groundkeeper:audit   read-only report in docs/audit/, plus suggested blueprint changes
/mc-groundkeeper:evolve  edit the blueprint, regenerate
/mc-groundkeeper:review  read-only multi-lens review, report in <git-dir>/review/
/mc-groundkeeper:address-review  judge and fix review feedback, one local commit per finding
```

## Parts of this repo

| Path | Role |
|---|---|
| `.claude-plugin/` | `plugin.json` and `marketplace.json`; the repo root is the plugin (`source: "./"`) |
| `skills/setup/`, `skills/audit/`, `skills/review/`, `skills/address-review/` | plugin skills; `setup/references/` holds the interview, blueprint, contract and existing-repo rules. `audit`, `review` and `address-review` are thin wrappers around the repo skills in `templates/.ai/skills/` |
| `agents/` | plugin agents: `review-lens.md` (read-only), a byte-identical copy of `templates/.claude/agents/review-lens.md` |
| `commands/evolve.md`, `commands/add.md` | the `/mc-groundkeeper:evolve` and `/mc-groundkeeper:add` commands |
| `generator/` | `cli.mjs` (`validate`, `generate [--dry-run]`), `lib/` (schema validation, conditions, renderer, manifest, apply), `schema/blueprint.schema.json`. Node ≥ 18, zero dependencies |
| `templates/` | the stack-agnostic layer. `*.tmpl` files are rendered, others copied. `__each_component__/` is emitted once per component not at `.`. Inclusion rules live in `generator/lib/conditions.mjs` |
| `recipes/` | one markdown file per stack (Python + uv, TypeScript + pnpm/Vite/React, Node backend, Go); shape in `recipes/README.md` |
| `examples/` | blueprints: greenfield, existing repo, and `self.blueprint.json` (this repo) |
| `tests/generator/` | unit tests and golden snapshots (`__snapshots__/`) per example blueprint |
| `tests/scripts/` | bash tests for the hook scripts |
| `tests/skills/`, `tests/recipes/`, `tests/plugin/` | lints and checks for skills, recipes and the plugin manifest; `tests/skills/<skill>/evals.json` hold the skill evals |
| `tests/e2e/` | greenfield and existing-repo flows end to end |
| `docs/index.html` | the project website (GitHub Pages from `/docs`, `docs/.nojekyll` turns Jekyll off), English and Polish in one file |

## Generator rules

- `pieces` (all when absent) selects which parts of the layer are emitted; shared files (`.claude/settings.json`, `agent.mk`, CI, entry points) are built from the picked pieces ([ADR 0011](adr/0011-pieces.md)).
- Output = templates selected by the blueprint; each file is `create`, `update`, `unchanged`, `conflict` or `skipped`; files the manifest knows but the blueprint no longer produces are reported as `orphan`.
- Seed-once files (ADR, lessons and areas indexes, `docs/open-questions.md`, `PRODUCT.md`) are created when missing and never updated; an existing CODEOWNERS makes the generator skip its own ([ADR 0008](adr/0008-seed-once-and-codeowners.md)).
- Hashes of written files go to `.ai/manifest.json`. A file edited since, or a file that was there before, is never overwritten: the new version lands in `<file>.new` and the exit code is 3 ([ADR 0006](adr/0006-manifest-no-overwrite.md)).
- Skills are symlinked from `.ai/skills/` into `.claude/skills/` and `.agents/skills/`.

## Dogfooding

This repo carries its own generated layer, from `examples/self.blueprint.json` (`.ai/blueprint.json` is a symlink to it):

```
node generator/cli.mjs generate --blueprint examples/self.blueprint.json --target .
```

- One component at `.`: per-directory guides would list `make -C <dir>` targets that do not exist here.
- `-include .ai/make/agent.mk` sits at the end of the root `Makefile`, so `help` stays the default target.
- CI is split: the hand-written `.github/workflows/ci.yml` runs `make check` (Node 22 and 24, Ubuntu and macOS) and `claude plugin validate .`; the generated `agent-layer.yml` runs `commit-format` and `pr-check` on PRs.
- The `guard` CI item is off for now: the kit ships fixture entry points and `TODO(OQ-…)` samples that `entrypoint-budget.sh` and `oq-check.sh` cannot skip yet (OQ-2 in `open-questions.md`). Co-change rules still run in the commit hooks.
- The root `CLAUDE.md` is for contributors; plugin users never load it ([ADR 0007](adr/0007-root-claude-md.md)).
- Git hooks are not installed automatically; run `make hooks-install` if you want them.
