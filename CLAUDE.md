@AGENTS.md

## Claude Code

- Hooks (`.claude/settings.json`, scripts in `.ai/hooks/`): session orientation at start; push and PR/MR creation ask first; hook bypasses are denied; `git commit` is blocked on doc debt; editing a file injects its knowledge entries; stopping is blocked while doc debt is uncommitted.
- Skills (`.claude/skills/`): address-review, audit-repo, capture-decision, capture-lesson, evolve-repo, finish-task, review.
