---
paths: [templates/.ai/skills/capture-decision/**, templates/.ai/skills/finish-task/**, templates/.ai/hooks/pr-check.sh, templates/docs/adr/**, templates/.github/pull_request_template.md, templates/.gitlab/merge_request_templates/**]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-05
---

# ADR 0005 — ADRs are written accepted and presented in the PR/MR

## Context

Agents on autopilot make decisions mid-task. A proposed-then-accepted gate interrupts the work; silent decisions are never reviewed.

## Decision

The agent writes an ADR with `status: accepted` the moment it decides, writes a superseding ADR instead of breaking an existing one, and never asks mid-task. `finish-task` lists every ADR written or superseded under `## Decisions made` in the PR/MR; the human objects in review. Push and opening a PR/MR always ask the user first.

## Alternative considered

A formal `proposed` status accepted at merge (an earlier design): every decision waits on a human, which kills autopilot and leaves stale `proposed` files.

## Consequences

- Work never stops for a decision; review happens once, in the PR/MR.
- A merged PR with an unchallenged ADR makes that decision binding.
- **Guardrail:** `pr-check.sh` fails when an ADR added in the range is missing from the PR body.
