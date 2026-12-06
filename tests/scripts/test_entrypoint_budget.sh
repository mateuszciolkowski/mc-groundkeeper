#!/usr/bin/env bash
. "$(dirname "$0")/lib.sh"
B=.ai/hooks/entrypoint-budget.sh
lines() { i=0; while [ $i -lt "$1" ]; do echo "line $i"; i=$((i + 1)); done; }
cd "$(mk_repo)"
assert_exit 0 "no entry points" -- bash $B
lines 80 > AGENTS.md; mkdir -p backend; lines 40 > backend/AGENTS.md; lines 20 > CLAUDE.md; lines 20 > backend/CLAUDE.md
assert_exit 0 "at budget" -- bash $B
lines 81 > AGENTS.md
out="$(bash $B 2>&1)"; rc=$?
assert_eq 1 "$rc" "root over 80"
assert_contains "$out" "AGENTS.md: 81 lines (max 80)" "names root"
lines 80 > AGENTS.md; printf 'x' >> AGENTS.md
assert_exit 1 "unterminated last line counts" -- bash $B
lines 80 > AGENTS.md; lines 41 > backend/AGENTS.md
out="$(bash $B 2>&1)"
assert_contains "$out" "backend/AGENTS.md: 41 lines (max 40)" "component over 40"
lines 40 > backend/AGENTS.md; lines 21 > backend/CLAUDE.md
assert_exit 1 "CLAUDE.md over 20" -- bash $B
lines 20 > backend/CLAUDE.md
git add -A; git commit -qm "chore: x"; lines 21 > CLAUDE.md
assert_exit 1 "tracked file checked from worktree" -- bash $B
lines 20 > CLAUDE.md
# 33 KiB across files, each within line budget
head -c 20000 /dev/zero | tr '\0' 'a' > AGENTS.md; head -c 13000 /dev/zero | tr '\0' 'b' > backend/AGENTS.md
out="$(bash $B 2>&1)"; rc=$?
assert_eq 1 "$rc" "chain over 32768 bytes"
assert_contains "$out" "33000 bytes" "names total"
lines 10 > AGENTS.md; lines 10 > backend/AGENTS.md
printf 'ok\nIMPORTANT: read this\nYou MUST run it\nDO NOT EVER push\nPR/MR and CI are fine\n' >> AGENTS.md
out="$(bash $B 2>&1)"; rc=$?
assert_eq 0 "$rc" "emphasis only warns"
assert_contains "$out" "AGENTS.md:12" "warns IMPORTANT"
assert_contains "$out" "AGENTS.md:13" "warns MUST"
assert_contains "$out" "AGENTS.md:14" "warns caps run"
case "$out" in *"AGENTS.md:15"*) fail "short caps flagged" ;; *) pass ;; esac
assert_exit 1 "rejects args" -- bash $B extra
(cd backend && bash ../$B >/dev/null 2>&1); assert_eq 0 "$?" "runs from a subdirectory"
finish
