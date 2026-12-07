---
paths: [generator/schema/**, generator/lib/conditions.mjs, generator/lib/apply.mjs, templates/AGENTS.md.tmpl, skills/setup/references/existing-repo.md]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-07
---

# ADR 0014 — What an existing repo already has goes into the blueprint

## Context

Setting up a repo that already works with agents (a two-client app with a 237-line `CLAUDE.md`, its own Claude Code hook, five ADRs, PRs targeting `dev`) showed four gaps. The generated `AGENTS.md` had no place for the repo's own rules, so the only choices were to lose them or hand-edit a generated file, which then conflicts on every regeneration ([ADR 0006](0006-manifest-no-overwrite.md)). The same held for hooks in `.claude/settings.json` and for a file the team keeps, such as `docs/README.md`. `BASE` was fixed to `origin/main`, so `make guard` and `pr-check` compared against the wrong branch.

## Decision

The blueprint carries these facts ([ADR 0002](0002-blueprint-contract.md)):

- `project.baseBranch`: the branch PRs/MRs target; default `main`.
- `custom.rules` and `components[].conventions`: one-line rules, rendered into the root and component `AGENTS.md`.
- `custom.hooks`: the repo's own Claude Code hooks, rendered into `.claude/settings.json` next to the kit's.
- `custom.keep`: generated files the repo keeps its own version of; planned as `skipped`, never written, never a conflict, dropped from the manifest.

Setup maps every section of an existing entry point to one of: a rule, a component convention, an area note, an existing doc, a co-change guard or an ADR, and shows the mapping in the plan.

## Alternative considered

Merging generated and existing entry points by hand (the file leaves the manifest and conflicts forever). An "adopt" command that records the disk hash of a kept file (hides later template changes without saying so; `custom.keep` is visible in the blueprint and in every plan). Raising the entry-point budgets for existing repos (the budgets are the point: detail belongs in docs that load only when needed).

## Consequences

- An existing repo regenerates without conflicts once setup is done, and its rules are in the blueprint where `evolve-repo` can change them.
- `custom.rules` is bounded only by the 80-line budget on the root `AGENTS.md`; a long list fails `make guard`, which is the signal to move detail into area notes.
- `custom.keep` can switch off any generated file, guards included. It is a blueprint change, so it shows in the plan and needs approval like any other.
- **Guardrail:** `tests/generator/existing-fit.test.mjs`.
