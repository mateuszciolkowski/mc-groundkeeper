#!/usr/bin/env bash
. "$(dirname "$0")/lib.sh"
U=.ai/hooks/unicode-guard.sh
cd "$(mk_repo)"
printf 'ok\nhid\xe2\x80\x8bden\n' > AGENTS.md
out="$(bash $U AGENTS.md 2>&1)"; rc=$?
assert_eq 1 "$rc" "zero-width space"
assert_contains "$out" "unicode-guard: AGENTS.md:2: U+200B" "names line"
printf 'a\xf3\xa0\x81\x81b\n' > .ai/guards.txt
assert_exit 1 "tag char" -- bash $U .ai/guards.txt
printf 'za\xc5\xbc\xc3\xb3\xc5\x82\xc4\x87\n' > AGENTS.md
assert_exit 0 "polish ok" -- bash $U AGENTS.md
printf 'a\xef\xbb\xbfb\n' > CLAUDE.md
assert_exit 1 "BOM" -- bash $U CLAUDE.md
printf 'a\xe2\x80\xaeb\n' > CLAUDE.md
assert_exit 1 "RLO" -- bash $U CLAUDE.md
printf 'a\xe2\x81\xa6b\n' > CLAUDE.md
assert_exit 1 "isolate" -- bash $U CLAUDE.md
rm .ai/guards.txt CLAUDE.md; printf 'clean\n' > AGENTS.md; printf 'a\xe2\x80\x8bb\n' > other.txt
git add -A
assert_exit 0 "staged: unscanned file ignored, scanned clean" -- bash $U --staged
printf 'a\xe2\x80\x8bb\n' > AGENTS.md; git add AGENTS.md
assert_exit 1 "staged hit" -- bash $U --staged
# staged blob, not worktree
cd "$(mk_repo)"
printf 'a\xe2\x80\x8bb\n' > AGENTS.md; git add AGENTS.md; printf 'clean\n' > AGENTS.md
assert_exit 1 "staged blob scanned, not worktree" -- bash $U --staged
git commit -qm "chore: x" --no-verify; printf 'clean\n' > AGENTS.md; git add AGENTS.md; git commit -qm "chore: y"
printf 'a\xe2\x80\x8bb\n' > AGENTS.md; git add AGENTS.md; git commit -qm "chore: z"; printf 'clean\n' > AGENTS.md
assert_exit 1 "range scans head blob" -- bash $U --range HEAD~1 HEAD
assert_exit 1 "range missing base" -- bash $U --range deadbeef HEAD
finish
