---
paths: [templates/.ai/hooks/**, templates/.ai/make/**, templates/.github/**, templates/.gitlab/**, templates/.gitlab-ci.yml.tmpl]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-05
---

# ADR 0003 — Target repos need only bash and git

## Context

Generated hooks run for any agent, in any CI image and on developer machines, including macOS with its stock bash 3.2 and Windows with Git Bash.

## Decision

Everything the kit installs into a target repo runs on bash (3.2 compatible) and git only: no Node, Python or `jq`, no associative arrays, `mapfile` or `${var,,}`. Node (≥ 18, zero dependencies) is used only by the generator, which runs where Claude Code runs.

## Alternative considered

Node scripts in the target (one language with the generator, but a runtime the target may not have); Python (same problem, plus version drift).

## Consequences

- Guards behave the same in Claude Code hooks, git hooks and CI.
- Parsing (front matter, JSON hook input) is done with `sed`/`awk` and must stay simple.
- **Guardrail:** `tests/scripts/` run every hook script; CI runs them on macOS and Ubuntu.
