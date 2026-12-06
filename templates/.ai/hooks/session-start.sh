#!/usr/bin/env bash
# SessionStart: short orientation (<= 10 lines). Side-effect free.
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
order="$(sed -n '/"readingOrder"/,/\]/p' .ai/config.json 2>/dev/null | grep -o '"[^"]*\.md"' | tr -d '"' | tr '\n' ' ')"
lessons=""
[ -d docs/lessons ] && lessons=", lessons with capture-lesson"
open="$(grep -c '^Status:[[:space:]]*open' docs/open-questions.md 2>/dev/null)"
text="$(grep -m1 '^Status:' AGENTS.md 2>/dev/null || echo 'Status: unknown (no AGENTS.md)')
Reading order: ${order:-AGENTS.md}
Open questions: ${open:-0} open (docs/open-questions.md)
Record decisions with capture-decision${lessons}; finish the task with finish-task.
Push and PR/MR creation need explicit user confirmation."
emit_ctx SessionStart "$text"
exit 0
