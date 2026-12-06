---
description: Change this repo's AI-native setup (platforms, components, CI, guards, knowledge, adapters) through .ai/blueprint.json and the generator
argument-hint: [what to change]
---

# Evolve

Requested change: $ARGUMENTS

**Plugin root: `${CLAUDE_PLUGIN_ROOT}`.** Claude Code substituted the absolute path here; the variable is not set in the Bash tool. This is the `<plugin-root>` that the repo skill evolve-repo asks for: its generator is `node "${CLAUDE_PLUGIN_ROOT}/generator/cli.mjs"`. Write that literal absolute path in every command.

1. **No `.ai/blueprint.json`:** the repo is not set up yet. Use the `setup` skill of this plugin (`/mc-groundkeeper:setup`) instead, and stop here.
2. **Otherwise** follow the repo skill `.ai/skills/evolve-repo/SKILL.md` (if the repo has no copy, `${CLAUDE_PLUGIN_ROOT}/templates/.ai/skills/evolve-repo/SKILL.md`) for the requested change, with its approval stop, conflict choices and orphan approval.
3. **Blueprint already edited:** if `git diff --quiet -- .ai/blueprint.json` fails (edited by hand, or from an audit's `## Suggested blueprint changes`), that edit is the change, together with any requested change above. Show `git diff -- .ai/blueprint.json` in the plan and continue at evolve-repo step 1: copy it to the draft (adding any requested change there) and validate.
4. **Nothing requested and the blueprint unchanged:** ask the user what to change.
