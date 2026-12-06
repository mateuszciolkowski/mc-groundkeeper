#!/usr/bin/env bash
. "$(dirname "$0")/lib.sh"
C=.ai/hooks/commit-format.sh
cd "$(mk_repo)"
chk() { printf '%s\n' "$1" > m.txt; bash $C m.txt >/dev/null 2>&1; echo $?; }
assert_eq 0 "$(chk 'feat(api): add x')" "conventional ok"
assert_eq 1 "$(chk 'added stuff')" "non-conventional"
assert_eq 0 "$(chk "Merge branch 'x'")" "merge ok"
assert_eq 0 "$(chk 'Revert "feat: x"')" "revert ok"
git commit -q --allow-empty -m "chore: init"; git commit -q --allow-empty -m "feat: a"; git commit -q --allow-empty -m "oops"
assert_exit 1 "range with bad msg" -- bash $C --range HEAD~2 HEAD
assert_exit 0 "range ok" -- bash $C --range HEAD~2 HEAD~1
finish
