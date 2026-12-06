#!/usr/bin/env bash
. "$(dirname "$0")/lib.sh"
I=.ai/hooks/install-git-hooks.sh
cd "$(mk_repo)"
out="$(bash $I)"
assert_eq ".ai/hooks/git" "$(git config core.hooksPath)" "hooksPath set"
assert_contains "$out" "installed" "prints installed"
cd "$(mk_repo)"; mkdir .husky
out="$(bash $I)"
assert_eq "" "$(git config core.hooksPath)" "husky: unchanged"
assert_contains "$out" "existing hook manager detected (husky)" "husky msg"
cd "$(mk_repo)"; touch .pre-commit-config.yaml
out="$(bash $I)"
assert_contains "$out" "(pre-commit)" "pre-commit msg"
cd "$(mk_repo)"; git config core.hooksPath .githooks
out="$(bash $I)"
assert_eq ".githooks" "$(git config core.hooksPath)" "custom hooksPath kept"
assert_contains "$out" "existing hook manager detected (core.hooksPath=.githooks)" "hooksPath msg"
# commit-msg hook end to end
cd "$(mk_repo)"; bash $I >/dev/null
: > .ai/guards.txt; git add .ai/guards.txt
git commit -q --allow-empty -m "bad msg" 2>/dev/null; assert_eq 1 "$?" "hook rejects bad msg" 
git commit -q --allow-empty -m "feat: ok"; assert_eq 0 "$?" "hook accepts good msg"
cd "$(mk_repo)"; printf '#!/bin/sh\n' > .git/hooks/pre-push; chmod +x .git/hooks/pre-push
out="$(bash $I)"
assert_eq "" "$(git config core.hooksPath)" "existing .git/hooks script: unchanged"
assert_contains "$out" "existing hooks (.git/hooks)" "existing hooks msg"
cd "$(mk_repo)"; touch lefthook.yml
out="$(bash $I)"
assert_contains "$out" "(lefthook)" "lefthook msg"
finish
