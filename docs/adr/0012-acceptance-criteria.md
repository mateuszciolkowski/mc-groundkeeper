---
paths: [templates/.ai/hooks/pr-check.sh, templates/.ai/skills/finish-task/**, templates/.ai/skills/review/**, templates/.claude/agents/**, templates/.github/pull_request_template.md, templates/.gitlab/merge_request_templates/**]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-07
---

# ADR 0012 — Every task carries acceptance criteria from start to hand-off

## Context

A task started from a sentence in the prompt. The agent decided on its own what "done" meant, and the manual test walk checked what the agent built, not what was asked for. The user's confirmation at the push answered a description of the change, not a list of what was ordered.

## Decision

At the start of a task the agent writes 3 to 7 checkable acceptance criteria to `TASK.md` in the git dir (never committed), from the request and without asking. The review copies it into the run dir, and the quality lens reports an unmet or unsupported criterion as HIGH. finish-task walks manual steps that cover every criterion, ticks each one with its evidence under a new `## Acceptance criteria` heading, and moves a criterion that turned out wrong to Assumptions with the reason. `pr-check` requires the heading and fails on an unchecked box. Missing `TASK.md` at the end: finish-task writes the criteria from the request and says so.

## Alternative considered

Ask the user to approve the criteria before coding: one more question mid-task, against the autopilot contract. The user sees the criteria at the hand-off instead, before the push.

## Consequences

- The hand-off answers "is what I asked for done", item by item, and a changed scope is visible before the push.
- PR/MR bodies have ten headings; bodies written for the old template fail `pr-check` until the heading is added (`None` passes).
- **Guardrail:** `tests/scripts/test_decisions.sh` covers the missing heading and an unchecked criterion.
