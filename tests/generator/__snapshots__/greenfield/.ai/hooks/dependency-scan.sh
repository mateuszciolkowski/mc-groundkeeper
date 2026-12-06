#!/usr/bin/env bash
# PostToolUse(Bash): after a dependency-changing command (.ai/dependency-patterns.txt) run `make security-deps`.
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"
cmd="$(json_field command)"
[ -n "$cmd" ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-.}" 2>/dev/null || exit 0
[ -f .ai/dependency-patterns.txt ] || exit 0
parts="$(printf '%s' "$cmd" | split_cmd | sed -E 's/^[[:space:]]+//')"
hit=0
while IFS= read -r pat; do
  case "$pat" in "" | "#"*) continue ;; esac
  printf '%s\n' "$parts" | grep -Eq -e "$pat" && { hit=1; break; }
done < .ai/dependency-patterns.txt
[ "$hit" -eq 1 ] || exit 0
out="$(make security-deps 2>&1 | tail -n 20)"
emit_ctx PostToolUse "Dependencies changed; make security-deps output (tail):
$out"
exit 0
