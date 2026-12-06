# Open questions

What we do not know yet. One entry per unknown, numbered in order, never renumbered:

    ## OQ-<n> — <short question>
    Status: open | resolved → ADR NNNN
    Scope: code | global
    What we don't know: …
    Why it matters: …
    How to find out: who to ask / what to measure / what to try
    Current interim decision: what the code does now and why

Mark every place in code that depends on an interim decision with `TODO(OQ-<n>)` (`Scope: code`). Use `Scope: global` when no single place depends on it. To resolve an entry: write an ADR, set `Status: resolved → ADR NNNN`, remove the `TODO(OQ-<n>)` markers.

## OQ-1 — What is the final project name?
Status: resolved → ADR 0009
Scope: global
What we don't know: What is the final project name?
Why it matters: The name is the plugin namespace, so it appears in every command (/ai-native-repo:setup) and in generated files.
How to find out: Maintainers pick it before the first public release.
Current interim decision: The working name ai-native-repo is used everywhere.

## OQ-2 — How should entrypoint-budget.sh and oq-check.sh skip files a kit repo ships as fixtures?
Status: open
Scope: global
What we don't know: How should entrypoint-budget.sh and oq-check.sh skip files a kit repo ships as fixtures?
Why it matters: Generator snapshots (tests/generator/__snapshots__/*/AGENTS.md) and skill evals contain entry points and TODO(OQ-N) samples, so both checks fail on this repo and the guard CI item cannot be enabled.
How to find out: Design an exclude list (for example a pathspec file in .ai/), add it to the hook templates with tests in tests/scripts/, then regenerate.
Current interim decision: The guard item is left out of ci.items here; doc co-change rules still run in the commit hooks (commit-guard.sh, git commit-msg).
