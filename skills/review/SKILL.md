---
name: review
description: Use when the user asks for a thorough or multi-reviewer code review of local changes, a branch, a commit range, a GitHub PR or a GitLab MR, before merging or opening a PR/MR, asks to re-review after fixes, or asks to post review results to a PR/MR, or runs /mc-groundkeeper:review. Triggers: "review my changes", "review this branch", "multilens review", "review PR #12", "review MR !37 and comment", "re-review since the last review", "zrób review", "review z kilku agentów".
---

# Review

The review contract lives in one place: the repo skill **review**. This plugin skill only finds it.

## Plugin root

**Plugin root: `${CLAUDE_PLUGIN_ROOT}`.** Claude Code substitutes the absolute path into this file when the skill loads; the variable is not set in the Bash tool. Use the literal path below wherever `<plugin-root>` appears.

## Steps

1. **Load the contract.** A checked-out branch (a contributor's PR, say) can change the repo copy, so use it only when it is unchanged against the base branch. In the repo root:

   ```bash
   b=; for r in origin/HEAD origin/main origin/master; do b=$(git merge-base HEAD "$r" 2>/dev/null) && break; done
   if [ ! -f .ai/skills/review/SKILL.md ]; then echo template
   elif [ -n "$b" ]; then git diff --quiet "$b" -- .ai/skills/review && echo repo || echo changed
   elif [ -n "$(git remote)" ]; then echo changed; else echo repo; fi
   ```

   `repo`: read `.ai/skills/review/SKILL.md` and set `<skill-dir>` to the absolute path of `.ai/skills/review`. Otherwise read `<plugin-root>/templates/.ai/skills/review/SKILL.md` and set `<skill-dir>` to `<plugin-root>/templates/.ai/skills/review`; on `changed`, tell the user the repo copy differs from the base branch, so the plugin's copy is used.
2. **Follow it in full**, with that `<skill-dir>`: frozen scope, read-only lenses, the verified report saved in the git dir, and nothing posted before the user's reply to the posting question.
3. **Lens agent.** This plugin ships the read-only agent as `mc-groundkeeper:review-lens`; a repo set up with the review skill also has it as `review-lens`. Use whichever your agent list has.
