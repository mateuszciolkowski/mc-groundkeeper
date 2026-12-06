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

## OQ-1 — How long may a member keep a borrowed book?
Status: open
Scope: global
What we don't know: How long may a member keep a borrowed book?
Why it matters: Due dates, overdue reminders and the return flow all depend on the loan period.
How to find out: Ask the librarians which loan period they use today.
Current interim decision: A fixed 14-day loan period, kept in one constant.
