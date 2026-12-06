# Contributing

## Setup

You need `node` ≥ 18 (CI tests 22 and 24), `bash`, `git` and `make`. There is nothing to install: the generator has zero dependencies.

```
make check            # lint + test (CI also runs `claude plugin validate .`)
make lint             # skill, recipe and plugin lints
make test-generator   # generator unit + snapshot tests
make test-scripts     # bash tests for the hook scripts
make test-e2e         # greenfield and existing-repo flows
```

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first. This repo uses its own agent layer: `AGENTS.md`, ADRs in `docs/adr/`, open questions in `docs/open-questions.md`. Optional: `make hooks-install` for the commit-msg hook.

## Rules

- Conventional commits (`feat:`, `fix:`, `docs:`, ...), small PRs, `make check` green before you open one. Fill in every section of the PR template.
- Target-repo scripts (`templates/.ai/hooks/`): bash 3.2 + git only. No `jq`, Python or Node; no associative arrays, `mapfile` or `${var,,}`.
- Generator: Node ≥ 18 ES modules, zero runtime dependencies.
- Generated GitHub workflows: `permissions: contents: read`, actions pinned by full SHA with a version comment, `pull_request` only, no `${{ github.event.* }}` inside `run:`, no `continue-on-error`.
- Examples use only the fictional Tiny Library (book lending) domain.
- A design decision gets an ADR (`docs/adr/`, `status: accepted`), listed under `## Decisions made` in the PR.

## Add a template

1. Add the file under `templates/` (`.tmpl` suffix to render it; `__each_component__/` for per-component files).
2. If it is optional, add its condition to `generator/lib/conditions.mjs`.
3. Refresh snapshots: `UPDATE_SNAPSHOTS=1 node --test tests/generator/cli.test.mjs`, then review the snapshot diff.
4. A new script in `.ai/hooks/` gets a test in `tests/scripts/test_<name>.sh`.

## Add a recipe

Follow "Adding a recipe" in [recipes/README.md](recipes/README.md), then run `node tests/recipes/lint.mjs`.

## Add or change a skill

Skills live in `skills/` (plugin) and `templates/.ai/skills/` (installed into target repos). Front matter is only `name` and `description` (starting "Use when"); `SKILL.md` stays under 500 lines (`node tests/skills/lint.mjs`).

Write the evals first: scenarios in `tests/skills/<skill>/evals.json`, run them against agents without the skill (baseline, should fail), then with it (should pass), and record results in `tests/skills/<skill>/baseline.md`.

## Regenerate this repo's layer

After changing templates or `examples/self.blueprint.json`:

```
node generator/cli.mjs generate --blueprint examples/self.blueprint.json --target .
```

Resolve any `<file>.new` by merging it into the file by hand, then delete the `.new`.
