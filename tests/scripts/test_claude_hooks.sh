#!/usr/bin/env bash
# Claude Code hook scripts: JSON on stdin -> JSON on stdout. bash 3.2 compatible.
. "$(dirname "$0")/lib.sh"

H=.ai/hooks
# hook <script> <json>: runs the hook from the repo; sets out and rc
hook() { out="$(printf '%s' "$2" | CLAUDE_PROJECT_DIR="$PWD" bash "$H/$1" 2>/dev/null)"; rc=$?; }
bash_json() { printf '{"session_id":"s1","tool_name":"Bash","tool_input":{"command":"%s"}}' "$1"; }
# jq-less field read for assertions (test side may use node)
ctx() { printf '%s' "$out" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.parse(s).hookSpecificOutput.additionalContext))'; }
commit_all() { git add -A && git commit -q -m "$1"; }

cd "$(mk_repo)"
printf 'src/billing/** -> docs/api.md\n' > .ai/guards.txt
mkdir -p src/billing docs/adr docs/lessons
echo x > src/billing/x.py; echo d > docs/api.md
printf -- '---\npaths: [src/billing/**]\nstatus: accepted\n---\n\n# ADR 1 — Late fees\n' > docs/adr/0001-late-fees.md
commit_all "chore: init"
export TMPDIR="$KIT_TMP"

# --- push-guard
for c in "git push" "git -C . push origin x" "/usr/bin/git push" "bash -c 'git push'" "npm test && git push" "gh pr create --fill" "glab mr create"; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_contains "$out" '"permissionDecision":"ask"' "push-guard ask: $c"
  assert_contains "$out" '"hookEventName":"PreToolUse"' "event name: $c"
done
for c in "env git push" "command git push" "eval git push" "eval \\\"git push\\\"" "exec git push" "timeout 5 git push" "nohup git push" "sudo git push" "echo x | xargs git push" "(git push)" "\$(git push)" "\`git push\`" "{ git push; }" "! git push" "if true; then git push; fi" "for r in a; do git push \$r; done" "git push&" "sleep 1 & git push" "\\\"git\\\" push" "git \\\"push\\\"" "git 'push'" "\\\\git push" "bash -lc 'git push'" "/bin/bash -c 'git push'" "git --git-dir .git push" "cd x && git -C \\\"my dir\\\" push" "echo \\\\\\\"; git push; echo \\\\\\\"" "# it's\ngit push\n# that's"; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_contains "$out" '"permissionDecision":"ask"' "push-guard ask (obfuscated): $c"
done
for c in "git -c core.hooksPath=/dev/null commit -m x" "git config core.hookspath x" "env git commit --no-verify" "(git commit -n -m x)" "FOO=1 SKIP=a git commit -m x"; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_contains "$out" '"permissionDecision":"deny"' "push-guard deny (obfuscated): $c"
done
for c in 'git -C \"$REPO\" push origin main' 'git -C $REPO push' 'git -c user.name=$NAME push' 'git -C \"${ROOT}\" push' 'gh -R \"$REPO\" pr create --fill' 'git $(echo push)' 'git `echo push`' "git \$'push'" 'git${IFS}push' '\"$(echo git)\" push' 'git -C dir \\\npush' 'gh pr \\\ncreate' 'git config --get core.hooksPath' 'grep -rn core.hooksPath .' 'git commit -m \"fix: set core.hooksPath in installer\"' 'git commit -m \"docs: explain SKIP= usage\"' 'export SKIP=lint' 'git push origin main && echo done \\' 'git push && echo \\' 'echo a\\\\\ngit push'; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_contains "$out" '"permissionDecision":"ask"' "push-guard ask (round 2): $c"
done
for c in 'git -C $d commit --no-verify -m x' 'git commit \\\n--no-verify' 'git commit --no-verify -m x && echo ok \\'; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_contains "$out" '"permissionDecision":"deny"' "push-guard deny (round 2): $c"
done
for c in 'git log -n 5 commit.txt' 'git -C dir commit -m x'; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_eq "0:" "$rc:$out" "push-guard silent (round 2): $c"
done
for c in "git commit --no-verify -m x" "git commit -n -m x" "SKIP=lint git commit -m x" "git config core.hooksPath /tmp"; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_contains "$out" '"permissionDecision":"deny"' "push-guard deny: $c"
done
for c in "git status" "git commit -m 'fix -n handling'" "git log --oneline"; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_eq "0:" "$rc:$out" "push-guard silent: $c"
done
# posting to a PR/MR/issue -> ask, like PR creation
for c in "gh pr comment 12 --body x" "gh -R o/r pr comment 12 -F body.md" "gh pr review 12 --approve" "gh pr review --request-changes -b x 12" "gh issue comment 3 -b x" "gh -R o/r issue comment 3 --body-file b.md" "glab mr note 3 -m x" "glab -R g/p mr note 3 --message x" "glab mr approve 3" "glab mr comment 3 -m x" "cd x && glab mr approve"; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_contains "$out" '"permissionDecision":"ask"' "push-guard ask (posting): $c"
done
for c in "gh pr view 12 --comments" "glab mr view 3" "glab mr view 3 --comments" "gh pr list" "gh issue view 3 --comments"; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_eq "0:" "$rc:$out" "push-guard silent (read-only view): $c"
done
# remote actions stronger than a push: merge, label edits, API writes -> ask
for c in "gh pr merge 12 --squash" "glab mr merge 3" "gh -R o/r pr merge 1" "gh api repos/o/r/pulls -f head=x -f base=main" "gh api -X POST repos/o/r/issues" "gh api -XDELETE repos/o/r/git/refs/heads/x" "gh api --method PUT repos/o/r/pulls/1/merge" "gh api --method=patch repos/o/r" "glab api --method POST projects/1/merge_requests" "gh api repos/o/r/labels -F name=x" "gh api repos/o/r/labels -fname=x" "gh api --input body.json repos/o/r/pulls" "gh pr edit 12 --add-label ratchet-approved" "glab mr update 3 --label ratchet-approved" "gh pr edit 12 --add-label=bug"; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_contains "$out" '"permissionDecision":"ask"' "push-guard ask (remote action): $c"
done
for c in "gh pr view 12" "gh api repos/o/r/contents/a-file.md" "gh api repos/o/r/pulls" "gh api -X GET repos/o/r/pulls -f state=open" "glab api projects/1/merge_requests" "gh pr list --label bug" "git config core.hooksPath" "git config --get core.hooksPath"; do
  hook push-guard.sh "$(bash_json "$c")"
  case "$out" in *'"deny"'*) fail "push-guard must not deny: $c" ;; *) pass ;; esac
done
for c in "gh pr view 12" "gh api repos/o/r/contents/a-file.md" "gh api repos/o/r/pulls" "gh api -X GET repos/o/r/pulls -f state=open" "glab api projects/1/merge_requests" "gh pr list --label bug"; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_eq "0:" "$rc:$out" "push-guard silent (read-only remote): $c"
done
for c in "git config --unset core.hooksPath" "git config --global core.hooksPath /x" "git config core.hooksPath=/x"; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_contains "$out" '"permissionDecision":"deny"' "push-guard deny (hooksPath write): $c"
done
# oversight.remote = pr: feature branches and PR/MR creation pass; protected pushes, posting, merge ask
printf '{\n  "version": 1,\n  "oversight": { "remote": "pr", "manualTest": true }\n}\n' > .ai/config.json
git checkout -q -b feat/x
for c in "git push" "git push -u origin feat/x" "gh pr create --fill" "glab mr create --fill" "git push origin feat/x && gh pr create --fill"; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_eq "0:" "$rc:$out" "push-guard pr mode silent: $c"
done
for c in "git push origin main" "git push origin HEAD:main" "git push origin feat/x:master" "git push --force" "git push -f origin feat/x" "git push --force-with-lease" "git push origin +feat/x" "git push --delete origin feat/x" "git push --tags" "gh pr comment 1 -b x" "gh pr review 1 --approve" "glab mr note 3 -m x" "gh pr merge 1" "gh api -X POST repos/o/r/issues" "gh pr edit 1 --add-label ratchet-approved"; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_contains "$out" '"permissionDecision":"ask"' "push-guard pr mode ask: $c"
done
git checkout -q main
hook push-guard.sh "$(bash_json "git push")"
assert_contains "$out" '"permissionDecision":"ask"' "push-guard pr mode ask: bare push on main"
hook push-guard.sh "$(bash_json "git commit --no-verify -m x")"
assert_contains "$out" '"permissionDecision":"deny"' "push-guard pr mode still denies hook bypass"
# oversight.remote = auto: remote actions pass; ratchet label asks and hook bypass is denied
printf '{\n  "version": 1,\n  "oversight": { "remote": "auto", "manualTest": false }\n}\n' > .ai/config.json
for c in "git push origin main" "git push --force" "gh pr create --fill" "gh pr comment 1 -b x" "gh pr merge 1 --squash" "gh api -X POST repos/o/r/issues"; do
  hook push-guard.sh "$(bash_json "$c")"
  assert_eq "0:" "$rc:$out" "push-guard auto mode silent: $c"
done
hook push-guard.sh "$(bash_json "gh pr edit 1 --add-label ratchet-approved")"
assert_contains "$out" '"permissionDecision":"ask"' "push-guard auto mode: ratchet label still asks"
hook push-guard.sh "$(bash_json "git commit -n -m x")"
assert_contains "$out" '"permissionDecision":"deny"' "push-guard auto mode still denies hook bypass"
rm .ai/config.json
git branch -q -D feat/x
hook push-guard.sh '{"garbage":'
assert_eq "0:" "$rc:$out" "push-guard malformed payload exits 0 silently"

# --- commit-guard
echo y >> src/billing/x.py   # unstaged change under guarded glob, nothing staged
hook commit-guard.sh "$(bash_json 'git commit -am \"feat: x\"')"
assert_contains "$out" '"permissionDecision":"deny"' "commit -am with unstaged guarded change denied"
assert_contains "$out" "docs/api.md" "deny reason names the doc"
hook commit-guard.sh "$(bash_json 'git commit -m \"feat: x\n\nDocs-Unchanged: renamed a private helper, public behaviour is unchanged\"')"
assert_eq "0:" "$rc:$out" "nothing staged + no -a -> allowed (nothing to commit)"
git add src/billing/x.py
hook commit-guard.sh "$(bash_json 'git commit -m \"feat: x\"')"
assert_contains "$out" '"permissionDecision":"deny"' "staged guarded change without doc denied"
hook commit-guard.sh "$(bash_json 'git commit -m \"feat: x\n\nDocs-Unchanged: renamed a private helper, public behaviour is unchanged\"')"
assert_eq "0:" "$rc:$out" "valid Docs-Unchanged allowed"
hook commit-guard.sh "$(bash_json 'git commit -m \"feat: x\n\nDocs-Unchanged: trivial\"')"
assert_contains "$out" '"permissionDecision":"deny"' "invalid override denied"
R='renamed a private helper, public behaviour is unchanged'
hook commit-guard.sh "$(bash_json "git commit -m \\\"refactor: x\\\" -m \\\"Docs-Unchanged: $R\\\"")"
assert_eq "0:" "$rc:$out" "override in a second -m allowed"
hook commit-guard.sh "$(bash_json "git commit -m \\\"refactor: x\\\" --trailer \\\"Docs-Unchanged: $R\\\"")"
assert_eq "0:" "$rc:$out" "override via --trailer allowed"
hook commit-guard.sh "$(bash_json "git commit -m 'refactor: x' --trailer=Docs-Unchanged=\\\"$R\\\"")"
assert_eq "0:" "$rc:$out" "override via --trailer=key=value allowed"
hook commit-guard.sh "$(bash_json 'git commit -m \"refactor: x\" --trailer \"Docs-Unchanged: trivial\"')"
assert_contains "$out" '"permissionDecision":"deny"' "invalid --trailer reason denied"
printf 'refactor: x\n\nDocs-Unchanged: %s\n' "$R" > "$KIT_TMP/msg-ok.txt"
printf 'refactor: x\n' > "$KIT_TMP/msg-no.txt"
hook commit-guard.sh "$(bash_json "git commit -F $KIT_TMP/msg-ok.txt")"
assert_eq "0:" "$rc:$out" "override in -F file allowed"
hook commit-guard.sh "$(bash_json "git commit --file=$KIT_TMP/msg-no.txt")"
assert_contains "$out" '"permissionDecision":"deny"' "-F file without override denied"
hook commit-guard.sh "$(bash_json "git commit -m \\\"\$(cat <<'EOF'\nrefactor: x\n\nDocs-Unchanged: $R\nEOF\n)\\\"")"
assert_eq "0:" "$rc:$out" "override in heredoc message allowed"
hook commit-guard.sh "$(bash_json "git commit -F - <<'EOF'\nrefactor: x\n\nDocs-Unchanged: $R\nEOF")"
assert_eq "0:" "$rc:$out" "override in -F - heredoc allowed"
hook commit-guard.sh "$(bash_json "git commit -m x\n# Docs-Unchanged: $R")"
assert_contains "$out" '"permissionDecision":"deny"' "override only in a shell comment denied"
hook commit-guard.sh "$(bash_json "git commit --author \\\"Docs-Unchanged: $R\\\" -m x")"
assert_contains "$out" '"permissionDecision":"deny"' "override in a non-message argument denied"
hook commit-guard.sh "$(bash_json 'git commit -m \"$MSG\"')"
assert_contains "$out" '"permissionDecision":"deny"' "unreadable message, no git hook: denied"
assert_contains "$out" "could not read the commit message" "unreadable message: says why, not 'add a trailer'"
hook commit-guard.sh "$(bash_json "git commit -F $KIT_TMP/missing.txt")"
assert_contains "$out" "could not read the commit message" "missing -F file: unreadable"
git config core.hooksPath .ai/hooks/git
hook commit-guard.sh "$(bash_json 'git commit -m \"$MSG\"')"
assert_eq "0:" "$rc:$out" "unreadable message, commit-msg hook installed: left to the hook"
git config --unset core.hooksPath
hook commit-guard.sh "$(bash_json 'git commit -m \"x\" -- docs/api.md')"
assert_eq "0:" "$rc:$out" "explicit pathspec outside guard allowed"
for c in 'git commit -sm \"feat: x\"' 'git commit -qm \"feat: x\"' 'git commit -S -m \"feat: x\"' \
  'git commit -m \"feat: x\" \"src/billing/x.py\"' "git commit -m x -- 'src/billing/x.py'"; do
  hook commit-guard.sh "$(bash_json "$c")"
  assert_contains "$out" '"permissionDecision":"deny"' "commit-guard deny (flag cluster / quoted pathspec): $c"
done
hook commit-guard.sh "$(bash_json 'git commit -sm \"x\" -- docs/api.md')"
assert_eq "0:" "$rc:$out" "-sm then explicit pathspec outside guard allowed"
hook commit-guard.sh "$(bash_json 'git status')"
assert_eq "0:" "$rc:$out" "non-commit command silent"
hook commit-guard.sh '{"x":'
assert_eq "0:" "$rc:$out" "commit-guard malformed payload exits 0"
git reset -q --hard

# --- knowledge-inject
KI='{"session_id":"s/1","tool_name":"Edit","tool_input":{"file_path":"'"$(pwd -P)"'/src/billing/x.py"}}'
hook knowledge-inject.sh "$KI"
assert_contains "$out" '"hookEventName":"PreToolUse"' "inject event"
assert_contains "$(ctx)" "docs/adr/0001-late-fees.md" "first touch mentions the ADR"
assert_contains "$(ctx)" "Knowledge for src/billing/x.py" "header names file"
hook knowledge-inject.sh "$KI"
assert_eq "0:" "$rc:$out" "second touch same session silent"
hook knowledge-inject.sh '{"session_id":"s2","tool_name":"Edit","tool_input":{"file_path":"'"$(pwd -P)"'/other/z.py"}}'
assert_eq "0:" "$rc:$out" "no match silent"
n=0
while [ $n -lt 50 ]; do
  n=$((n + 1))
  printf -- '---\npaths: [big/**]\nstatus: accepted\n---\n\n# ADR %s — a fairly long decision title for padding\n' "$n" > "docs/adr/01$n-big.md"
done
hook knowledge-inject.sh '{"session_id":"s3","tool_name":"Write","tool_input":{"file_path":"'"$(pwd -P)"'/big/a.py"}}'
c="$(ctx)"
[ "${#c}" -le 2000 ] && pass || fail "inject <= 2000 chars (got ${#c})"
case "$c" in *"more: run knowledge-lookup.sh"*) pass ;; *) fail "inject ends with more hint" ;; esac
git clean -fdq; git checkout -q . 2>/dev/null

# --- stop-check
mkdir -p docs/lessons # knowledge layer on (git clean above removed the empty dir)
echo y >> src/billing/x.py
hook stop-check.sh '{"session_id":"t1","stop_hook_active":false}'
assert_contains "$out" '"decision":"block"' "dirty guarded file without doc blocks"
hook stop-check.sh '{"session_id":"t1","stop_hook_active":true}'
assert_eq "0:" "$rc:$out" "stop_hook_active allows"
git checkout -q .
echo z > src/billing/y.py; echo zd >> docs/api.md
git add -A; git commit -q -m "fix: late fee rounding"
hook stop-check.sh '{"session_id":"t2","stop_hook_active":false}'
assert_eq 0 "$rc" "fix HEAD does not block"
assert_contains "$out" '"hookEventName":"Stop"' "stop event name"
assert_contains "$(ctx)" "capture-lesson" "lesson reminder"
case "$out" in *'"decision"'*) fail "reminder must not block" ;; *) pass ;; esac
hook stop-check.sh '{"session_id":"t2","stop_hook_active":false}'
assert_eq "0:" "$rc:$out" "second call silent"
git checkout -q -b feat/x
echo q > q.txt; git add q.txt; git commit -q -m "feat: q"
hook stop-check.sh '{"session_id":"t3","stop_hook_active":false}'
assert_contains "$(ctx)" "finish-task" "finish-task reminder on feature branch"
hook stop-check.sh '{"session_id":"t4","stop_hook_active":false}' # HEAD feat, not fix
case "$(ctx)" in *capture-lesson*) fail "no lesson nudge for feat HEAD" ;; *) pass ;; esac
rm -rf docs/lessons # knowledge layer off
echo w > w.txt; git add w.txt; git commit -q -m "fix: w"
hook stop-check.sh '{"session_id":"t5","stop_hook_active":false}'
assert_eq 0 "$rc" "stop-check exit 0 without docs/lessons"
assert_contains "$(ctx)" "finish-task" "hook ran (finish-task nudge) without docs/lessons"
case "$(ctx)" in *capture-lesson*) fail "no lesson nudge without docs/lessons" ;; *) pass ;; esac
mkdir -p docs/lessons

# --- session-start
printf 'Status: bootstrapped\n' > AGENTS.md
printf '{"readingOrder": [\n "AGENTS.md",\n "docs/ARCHITECTURE.md"\n]}\n' > .ai/config.json
printf '## OQ-1 a\nStatus: open\n\n## OQ-2 b\nStatus: resolved\n\n## OQ-3 c\nStatus: open\n' > docs/open-questions.md
hook session-start.sh '{"session_id":"u1","source":"startup"}'
c="$(ctx)"
assert_eq 0 "$rc" "session-start exit 0"
[ "$(printf '%s\n' "$c" | wc -l | tr -d ' ')" -le 10 ] && pass || fail "session-start <= 10 lines"
assert_contains "$c" "Status: bootstrapped" "status line"
assert_contains "$c" "2 open" "open-questions count"
assert_contains "$c" "finish-task" "directive"
assert_contains "$c" "confirmation" "push reminder"
assert_contains "$out" '"hookEventName":"SessionStart"' "session-start event"
assert_contains "$c" "capture-lesson" "lesson skill named with knowledge layer"
mv docs/lessons docs/lessons.off
hook session-start.sh '{"session_id":"u2","source":"startup"}'
c="$(ctx)"
case "$c" in *capture-lesson*) fail "session-start: no capture-lesson without docs/lessons" ;; *) pass ;; esac
assert_contains "$c" "capture-decision" "decision skill still named without knowledge layer"
mv docs/lessons.off docs/lessons

# --- dependency-scan
printf '^uv (add|remove)\n^pip install\n' > .ai/dependency-patterns.txt
printf 'security-deps:\n\t@echo scanned-ok\n' > Makefile
hook dependency-scan.sh "$(bash_json 'cd x && uv add requests')"
assert_contains "$(ctx)" "scanned-ok" "dependency-scan runs make security-deps"
assert_contains "$out" '"hookEventName":"PostToolUse"' "post event"
hook dependency-scan.sh "$(bash_json 'ls')"
assert_eq "0:" "$rc:$out" "dependency-scan silent for other commands"

finish
