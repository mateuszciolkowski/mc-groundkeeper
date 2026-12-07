---
paths: [generator/schema/**, templates/.ai/hooks/push-guard.sh, templates/.claude/settings.json.tmpl, templates/.ai/skills/finish-task/**, templates/.ai/skills/review/**, skills/setup/**]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-07
---

# ADR 0010 — Human in the loop is a setup choice, "ask" stays the default

## Context

ADR 0005 ends with "Push and opening a PR/MR always ask the user first." Teams differ: most want every push confirmed, sandboxes and bots want no checkpoint. A fixed rule pushed users to edit generated settings by hand, which conflicts on every regeneration. Extra review lenses (agy, Cloudflare) had the same problem: asked about on every review.

## Decision

This supersedes the last sentence of ADR 0005; the rest of ADR 0005 stands. The blueprint gets `oversight.remote`: `ask` (default, recommended: push, PR/MR, posting and merge wait for the user) or `auto` (no confirmation). `oversight.manualTest` (default `true`) makes finish-task walk the manual test steps and report what it saw. `agents.reviewLenses` records extra review lenses chosen at setup, which then run without asking. Both land in `.ai/config.json`; push-guard and the skills read them there.

## Alternative considered

A middle mode where the agent pushes its own branch and opens the PR/MR while merge still asks: it only moved the moment of review from the chat to the PR, and its protected-branch matching by name added hook logic for little gain. Dropped before release.

Keep "always ask" and document how to loosen settings by hand: edits get overwritten or conflict on regeneration, and the hook would still ask.

## Consequences

- Each team picks its checkpoint once, in the interview, with "ask" recommended.
- Hook-bypass denies, guards, the ratchet and the ratchet-approved label ask stay in every mode.
- **Guardrail:** editing `.ai/config.json` or `.ai/blueprint.json` asks in `.claude/settings.json`; the review skill reads `review.lenses` from the base tree only; `tests/scripts/test_claude_hooks.sh` covers every mode of push-guard.
