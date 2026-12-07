---
description: Add one piece of the agent layer (entity docs, doc guard, ratchet, knowledge, CI, ...) to this repo, fitted to the code that is already there
argument-hint: <piece> [details]
---

# Add

Requested: $ARGUMENTS

**Plugin root: `${CLAUDE_PLUGIN_ROOT}`.** Claude Code substituted the absolute path here; the variable is not set in the Bash tool. Write that literal path wherever a skill asks for `<plugin-root>`.

Pieces and what each one installs: `${CLAUDE_PLUGIN_ROOT}/skills/setup/references/pieces.md`. Map plain words to a piece ("entity docs", "dokumentacja encji", "DB docs" = `entity-docs`; "docs must follow code" = `doc-guard`; "lint baseline" = `ratchet`). Nothing requested, or no clear match: list the pieces in one line each and ask which.

1. **No `.ai/blueprint.json`:** use this plugin's `setup` skill in **Pick** mode with only the requested pieces, and stop here.
2. **Otherwise** follow `/mc-groundkeeper:evolve` with the change "add piece `<piece>`". When the blueprint has no `pieces` key, every piece is already installed: say so and stop.
