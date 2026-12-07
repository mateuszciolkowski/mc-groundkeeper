@AGENTS.md

## Claude Code

- Hooks (`.claude/settings.json`, scripts in `.ai/hooks/`): session orientation at start; push and PR/MR creation ask first; hook bypasses are denied; `git commit` is blocked on doc debt; editing a file injects its knowledge entries; dependency changes run `make security-deps`; stopping is blocked while doc debt is uncommitted.
- Skills (`.claude/skills/`): address-review, audit-repo, capture-decision, capture-lesson, database-docs, evolve-repo, finish-task, product-guard, review.
