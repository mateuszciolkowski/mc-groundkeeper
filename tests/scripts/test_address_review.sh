#!/usr/bin/env bash
# address-review scripts: check-pr-context, fetch-review-threads, last-review-only,
# fetch-mr-discussions. Stub gh/glab on PATH serve canned JSON from $FIX and log
# every call; a remote write is logged as WRITE. Never touches a real remote.
# bash 3.2 compatible.
. "$(dirname "$0")/lib.sh"

S="$KIT_ROOT/templates/.ai/skills/address-review/scripts"
BIN="$KIT_TMP/bin"
FIX="$KIT_TMP/fix"
LOG="$KIT_TMP/cli.log"
mkdir -p "$BIN" "$FIX"
export FIX LOG
: >"$LOG"

# One stub for gh and glab: logs args, flags writes, serves $FIX/<name>.
cat >"$BIN/gh" <<'STUB'
#!/usr/bin/env bash
cli="$(basename "$0")"
printf '%s %s\n' "$cli" "$*" >>"$LOG"
# Drop "--hostname <host>" so the dispatch below sees the subcommand and path.
args=(); skip=""
for a in "$@"; do
  if [ -n "$skip" ]; then skip=""; continue; fi
  if [ "$a" = --hostname ]; then skip=1; continue; fi
  args+=("$a")
done
set -- "${args[@]}"
write=""
case " $* " in *" -X "*|*" --method "*|*" --input "*|*mutation*) write=1 ;; esac
case "$1 $2" in "pr comment"|"pr review"|"pr merge"|"mr note"|"mr approve"|"mr merge"|"mr update") write=1 ;; esac
if [ "$1" = api ] && [ "$2" != graphql ]; then
  case " $* " in *" -f "*|*" -F "*|*" --field "*|*" --raw-field "*) write=1 ;; esac
fi
[ -z "$write" ] || { echo "WRITE $cli $*" >>"$LOG"; exit 99; }
serve() { # name: serves $FIX/name, or $FIX/name.N on the N-th call when it exists
  n=$(( $(cat "$FIX/$1.calls" 2>/dev/null || echo 0) + 1 )); echo "$n" >"$FIX/$1.calls"
  [ -f "$FIX/$1.fail" ] && exit 1
  if [ -f "$FIX/$1.$n" ]; then cat "$FIX/$1.$n"; else cat "$FIX/$1"; fi
}
case "$1 $2" in
  "auth status") exit 98 ;;
  "pr view"|"mr view")
    [ -f "$FIX/noauth" ] && { echo "To get started, please run: $cli auth login" >&2; exit 4; }
    [ -f "$FIX/notfound" ] && { echo "no pull requests found for branch" >&2; exit 1; }
    if [ "$1" = pr ]; then serve pr-view; else serve mr-view; fi ;;
  "api graphql") serve graphql ;;
  "api --paginate") case "$3" in *discussions*) serve discussions ;; *) exit 90 ;; esac ;;
  api*)
    case "$2" in
      */reviews*) serve reviews ;;
      */comments*) serve comments ;;
      projects/*/merge_requests/*) serve mr ;;
      *) exit 90 ;;
    esac ;;
  *) exit 90 ;;
esac
STUB
chmod +x "$BIN/gh"
cp "$BIN/gh" "$BIN/glab"
PATH="$BIN:$PATH"
export PATH

run() { out="$("$@" 2>"$KIT_TMP/err")"; rc=$?; err="$(cat "$KIT_TMP/err")"; }
j() { jq -r "$1" <<<"$out"; }
reset_fix() { rm -f "$FIX"/*; }

# ---------- check-pr-context.sh ----------
bare="$KIT_TMP/remote.git"
git init -q --bare "$bare"
cd "$(mk_repo)" || exit 1
git commit -q --allow-empty -m "chore: init"
git remote add origin "$bare"
git checkout -q -b feature/loans
git commit -q --allow-empty -m "feat: renew"
git push -q -u origin feature/loans 2>/dev/null
printf '7\thttps://github.test/acme/app/pull/7\tfeature/loans\n' >"$FIX/pr-view"

run "$BASH" "$S/check-pr-context.sh"
assert_eq 0 "$rc" "ready: exit 0 ($err)"
assert_eq "ready 7 acme/app origin 0 github github.test" "$(j '[.status,.number,.repository,.remote,.ahead,.platform,.host]|join(" ")')" "ready: fields"

git commit -q --allow-empty -m "fix: local fix not pushed"
run "$BASH" "$S/check-pr-context.sh" 7
assert_eq 0 "$rc" "ahead of remote is ready, not an error (second run after own commits)"
assert_eq 1 "$(j .ahead)" "ahead counts unpushed commits"

git push -q origin feature/loans 2>/dev/null
git reset -q --hard HEAD~1
run "$BASH" "$S/check-pr-context.sh"
assert_eq 15 "$rc" "behind remote fails"
assert_contains "$err" '"status":"branch_behind"' "behind status"

git commit -q --allow-empty -m "feat: other local work"
run "$BASH" "$S/check-pr-context.sh"
assert_eq 16 "$rc" "diverged fails"
assert_contains "$err" '"status":"branch_diverged"' "diverged status"
git reset -q --hard origin/feature/loans

# Fork PR: head branch lives on the upstream remote, not origin.
fork="$KIT_TMP/fork.git"
git init -q --bare "$fork"
git remote add fork "$fork"
git push -q -u fork feature/loans 2>/dev/null
git remote set-url origin "$KIT_TMP/missing.git"
run "$BASH" "$S/check-pr-context.sh"
assert_eq 0 "$rc" "fork remote: ready via branch upstream ($err)"
assert_eq fork "$(j .remote)" "fork remote: remote taken from the upstream"
git remote set-url origin "$bare"

git checkout -q -b other
run "$BASH" "$S/check-pr-context.sh"
assert_eq 13 "$rc" "branch mismatch"
git checkout -q feature/loans

printf '7\thttps://github.test/acme/app/pull/7\tfeature/"loans\n' >"$FIX/pr-view"
git checkout -q -b 'feature/"loans'
git push -q -u origin 'feature/"loans' 2>/dev/null
run "$BASH" "$S/check-pr-context.sh"
assert_eq 0 "$rc" "quote in branch name"
jq -e . <<<"$out" >/dev/null 2>&1 && pass || fail "quote in branch name: output is valid JSON"
git checkout -q feature/loans
printf '7\thttps://github.test/acme/app/pull/7\tfeature/loans\n' >"$FIX/pr-view"

touch "$FIX/noauth"
run "$BASH" "$S/check-pr-context.sh"
assert_eq 10 "$rc" "no auth"
rm -f "$FIX/noauth"
touch "$FIX/notfound"
run "$BASH" "$S/check-pr-context.sh"
assert_eq 11 "$rc" "no PR"
rm -f "$FIX/notfound"
case "$(cat "$LOG")" in *"auth status"*) fail "no auth status pre-check (it fails on any broken host)" ;; *) pass ;; esac
run "$BASH" "$S/check-pr-context.sh" 1 2
assert_eq 64 "$rc" "two args is a usage error"

printf '{"iid":3,"web_url":"https://gitlab.test/acme/sub/app/-/merge_requests/3","source_branch":"feature/loans"}\n' >"$FIX/mr-view"
run "$BASH" "$S/check-pr-context.sh" --gitlab 3
assert_eq 0 "$rc" "gitlab: ready ($err)"
assert_eq "gitlab 3 acme/sub/app gitlab.test" "$(j '[.platform,.number,.repository,.host]|join(" ")')" "gitlab: fields with a subgroup"

# Missing CLI is reported as missing, not as auth_required.
mkdir -p "$KIT_TMP/nogh"
for t in git jq dirname basename cat; do ln -sf "$(command -v $t)" "$KIT_TMP/nogh/$t"; done
out="$(PATH="$KIT_TMP/nogh" "$BASH" "$S/check-pr-context.sh" 2>&1)"; rc=$?
assert_eq 69 "$rc" "missing gh: exit 69"
assert_contains "$out" missing_tool "missing gh: status"

# ---------- fetch-review-threads.sh ----------
reset_fix
# Two GraphQL pages (multi-page), a bot reviewer, a reply chain, a non-member.
cat >"$FIX/graphql" <<'JSON'
{"data":{"repository":{"pullRequest":{"number":7,"url":"https://github.test/acme/app/pull/7","headRefName":"feature/loans","author":{"login":"author"},"reviewThreads":{"pageInfo":{"hasNextPage":true,"endCursor":"c1"},"nodes":[
 {"id":"T_1","isResolved":false,"isOutdated":false,"path":"src/loans.py","line":12,"originalLine":12,"comments":{"pageInfo":{"hasNextPage":false},"nodes":[
  {"id":"C_1","body":"return_loan does not check the borrower","createdAt":"2026-07-01T10:00:05Z","authorAssociation":"MEMBER","author":{"login":"lint-bot"},"commit":{"oid":"aaa1111"},"pullRequestReview":{"databaseId":501}}]}}]}}}}}
{"data":{"repository":{"pullRequest":{"number":7,"url":"https://github.test/acme/app/pull/7","headRefName":"feature/loans","author":{"login":"author"},"reviewThreads":{"pageInfo":{"hasNextPage":false,"endCursor":null},"nodes":[
 {"id":"T_2","isResolved":true,"isOutdated":true,"path":"src/db.py","line":null,"originalLine":4,"comments":{"pageInfo":{"hasNextPage":true},"nodes":[
  {"id":"C_2","body":"close the cursor","createdAt":"2026-07-01T09:00:00Z","authorAssociation":"NONE","author":{"login":"reviewer-a"},"commit":null,"pullRequestReview":{"databaseId":400}}]}}]}}}}}
JSON
printf '%s\n' '[{"id":400,"user":{"login":"reviewer-a"},"author_association":"NONE","body":"","state":"COMMENTED","submitted_at":"2026-07-01T09:00:00Z","commit_id":"aaa0000"}]' \
  '[{"id":501,"user":{"login":"lint-bot[bot]"},"author_association":"MEMBER","body":"Two issues in the loan code.","state":"CHANGES_REQUESTED","submitted_at":"2026-07-01T10:00:00Z","commit_id":"aaa1111"},{"id":502,"user":{"login":"author"},"author_association":"OWNER","body":"draft note","state":"PENDING","submitted_at":null,"commit_id":"aaa1111"}]' >"$FIX/reviews"
printf '%s\n' '[{"id":9001,"user":{"login":"reviewer-a"},"author_association":"NONE","body":"Please also add a test for overdue loans.","created_at":"2026-07-01T11:00:00Z"}]' >"$FIX/comments"

: >"$LOG"
run "$BASH" "$S/fetch-review-threads.sh" acme/app 7 ghe.test
assert_eq 0 "$rc" "fetch: exit 0 ($err)"
assert_eq 3 "$(grep -c -- '--hostname ghe.test' "$LOG")" "fetch: every gh api call goes to the given host"
assert_eq "T_1,T_2" "$(j '[.threads[].id]|join(",")')" "fetch: threads from both GraphQL pages"
assert_eq "lint-bot 501" "$(j '.threads[0].comments[0] | "\(.author) \(.reviewId)"')" "fetch: GraphQL login and review id"
assert_eq "lint-bot" "$(j '.reviews[0].author')" "fetch: [bot] suffix stripped from REST login"
assert_eq 501 "$(j '[.reviews[].id]|join(",")')" "fetch: empty-body and PENDING reviews dropped, second REST page read"
assert_eq "9001 NONE" "$(j '.conversation[0] | "\(.id) \(.association)"')" "fetch: PR conversation comments with association"
assert_eq "true true" "$(j '.threads[1] | "\(.isOutdated) \(.truncated)"')" "fetch: isOutdated and truncated"
assert_eq author "$(j .pr.author)" "fetch: PR author"
assert_contains "$(cat "$LOG")" "repos/acme/app/issues/7/comments" "fetch: conversation endpoint called"
assert_contains "$(cat "$LOG")" "-f owner=acme" "fetch: owner passed as a string (-f)"
case "$(cat "$LOG")" in *WRITE*) fail "fetch: a remote write was attempted" ;; *) pass ;; esac

run "$BASH" "$S/fetch-review-threads.sh" acme/acme 7
assert_eq 0 "$rc" "fetch: owner equal to name is accepted"
run "$BASH" "$S/fetch-review-threads.sh" acme 7
assert_eq 64 "$rc" "fetch: repository without a slash rejected"
run "$BASH" "$S/fetch-review-threads.sh" acme/app 7x
assert_eq 64 "$rc" "fetch: non-digit PR number rejected"
touch "$FIX/reviews.fail"
run "$BASH" "$S/fetch-review-threads.sh" acme/app 7
[ "$rc" -ne 0 ] && [ -z "$out" ] && pass || fail "fetch: a gh failure fails closed with no output (rc=$rc)"
rm -f "$FIX/reviews.fail"

# Re-fetch sees a review that arrived after the first fetch (no caching).
rm -f "$FIX"/*.calls
printf '%s\n' '[]' >"$FIX/comments.2"
printf '%s\n' '[{"id":777,"user":{"login":"reviewer-a"},"author_association":"NONE","body":"Re-review: the fix misses renewals.","state":"COMMENTED","submitted_at":"2026-07-02T08:00:00Z","commit_id":"bbb2222"}]' >"$FIX/reviews.2"
run "$BASH" "$S/fetch-review-threads.sh" acme/app 7
first="$out"
run "$BASH" "$S/fetch-review-threads.sh" acme/app 7
assert_eq "false true" "$(jq -r '[.reviews[].id] | index(777) != null' <<<"$first") $(j '[.reviews[].id] | index(777) != null')" "refetch: new review only in the second fetch"
fetched="$out"

# ---------- last-review-only.sh ----------
cat >"$KIT_TMP/batch.json" <<'JSON'
{"pr":{"number":7,"author":"author"},
 "threads":[
  {"id":"T_old","isResolved":false,"path":"a.py","line":3,"comments":[{"id":"C11","author":"reviewer-a","createdAt":"2026-07-01T10:00:00Z","body":"old note","reviewId":100}]},
  {"id":"T_new1","isResolved":false,"path":"b.py","line":7,"comments":[{"id":"C12","author":"lint-bot","createdAt":"2026-07-28T09:09:00Z","body":"inline one","reviewId":900}]},
  {"id":"T_new2","isResolved":false,"path":"c.py","line":8,"comments":[{"id":"C13","author":"lint-bot","createdAt":"2026-07-28T09:00:20Z","body":"inline two","reviewId":900}]},
  {"id":"T_reply","isResolved":false,"path":"a.py","line":3,"comments":[{"id":"C14","author":"author","createdAt":"2026-07-29T08:00:00Z","body":"author reply"}]}
 ],
 "reviews":[
  {"id":900,"author":"lint-bot","submittedAt":"2026-07-28T09:00:00Z","state":"CHANGES_REQUESTED","body":"Overall: two problems."},
  {"id":901,"author":"lint-bot","submittedAt":"2026-07-28T09:01:00Z","state":"COMMENTED","body":"Second review in the same window."}],
 "conversation":[]}
JSON
run "$BASH" "$S/last-review-only.sh" "$KIT_TMP/batch.json"
assert_eq 0 "$rc" "last: exit 0 ($err)"
assert_eq "T_new1,T_new2" "$(j '[.inline[].threadId]|sort|join(",")')" "last: inline comments batch by review id, not by a time window"
assert_eq "900" "$(j '[.reviews[].id]|join(",")')" "last: the review of that batch"
assert_eq 2 "$(j .ignoredReviewerItems)" "last: older item and the other review counted as ignored"
assert_eq 1 "$(j .prAuthorRepliesLater)" "last: later author reply counted"

cat >"$KIT_TMP/two.json" <<'JSON'
{"pr":{"author":"author"},"threads":[],"conversation":[],
 "reviews":[{"id":7,"author":"reviewer-a","submittedAt":"2026-07-01T10:00:00Z","body":"one"},{"id":8,"author":"reviewer-a","submittedAt":"2026-07-01T10:01:00Z","body":"two"}]}
JSON
run "$BASH" "$S/last-review-only.sh" "$KIT_TMP/two.json"
assert_eq "8 1" "$(j '"\([.reviews[].id]|join(",")) \(.ignoredReviewerItems)"')" "last: second review in a window is not dropped silently"

out="$(printf '%s' "$fetched" | "$BASH" "$S/last-review-only.sh")"
assert_eq "777 reviewer-a" "$(j '"\(.reviews[0].id) \(.author)"')" "last: reads stdin, real fetch shape"

out="$(printf '%s' '{"pr":{"author":"author"},"threads":[],"reviews":[]}' | "$BASH" "$S/last-review-only.sh")"
assert_eq true "$(j .empty)" "last: empty feedback"

# A review report posted by the PR author (marker comment) is reviewer feedback.
cat >"$KIT_TMP/marker.json" <<'JSON'
{"pr":{"author":"author"},"threads":[],
 "reviews":[{"id":40,"author":"reviewer-a","submittedAt":"2026-07-01T09:00:00Z","body":"older human review"}],
 "conversation":[{"id":41,"author":"author","createdAt":"2026-07-02T09:00:00Z","body":"<!-- review-report v1 head=aaaa base=bbbb source=github#7 verdict=request-changes -->\n## Review"},
                 {"id":42,"author":"author","createdAt":"2026-07-02T10:00:00Z","body":"thanks, on it"}]}
JSON
run "$BASH" "$S/last-review-only.sh" "$KIT_TMP/marker.json"
assert_eq "41 author 1" "$(j '"\(.conversation[0].id) \(.author) \(.ignoredReviewerItems)"')" "last: the author's own review-report comment is the latest review"
assert_eq "1 false" "$(j '"\(.prAuthorRepliesLater) \(.empty)"')" "last: a plain author comment after it is a reply"

# A CI bot's conversation comment does not outrank a human review a minute earlier.
cat >"$KIT_TMP/bot.json" <<'JSON'
{"pr":{"author":"author"},"threads":[],
 "reviews":[{"id":50,"author":"reviewer-a","submittedAt":"2026-07-01T10:00:00Z","body":"needs a test"}],
 "conversation":[{"id":51,"author":"coverage-bot","createdAt":"2026-07-01T10:01:00Z","body":"Coverage 81%"}]}
JSON
run "$BASH" "$S/last-review-only.sh" "$KIT_TMP/bot.json"
assert_eq "50 1" "$(j '"\([.reviews[].id]|join(",")) \(.ignoredReviewerItems)"')" "last: review wins over a newer bot conversation comment"
out="$(printf '%s' '{"pr":{"author":"author"},"threads":[],"reviews":[],"conversation":[{"id":60,"author":"reviewer-a","createdAt":"2026-07-01T10:00:00Z","body":"please rename"}]}' | "$BASH" "$S/last-review-only.sh")"
assert_eq 60 "$(j '.conversation[0].id')" "last: conversation comments count when nothing else exists"

# Offsets are converted: 12:30+02:00 (10:30Z) is newer than 10:20Z.
out="$(printf '%s' '{"pr":{"author":"author"},"threads":[],"conversation":[],"reviews":[{"id":70,"author":"reviewer-a","submittedAt":"2026-07-01T10:20:00Z","body":"a"},{"id":71,"author":"reviewer-b","submittedAt":"2026-07-01T12:30:00+02:00","body":"b"}]}' | "$BASH" "$S/last-review-only.sh")"
assert_eq 71 "$(j '.reviews[0].id')" "last: non-UTC offsets converted"
printf '%s' '{"pr":{"author":"author"},"threads":[],"conversation":[],"reviews":[{"id":72,"author":"reviewer-a","submittedAt":"yesterday","body":"a"}]}' | "$BASH" "$S/last-review-only.sh" >/dev/null 2>&1
[ $? -ne 0 ] && pass || fail "last: an unreadable timestamp fails closed"

# ---------- fetch-mr-discussions.sh ----------
reset_fix
printf '%s\n' '{"iid":3,"web_url":"https://gitlab.test/acme/sub/app/-/merge_requests/3","source_branch":"feature/loans","author":{"username":"author"}}' >"$FIX/mr"
cat >"$FIX/discussions" <<'JSON'
[{"id":"d1","individual_note":false,"notes":[
  {"id":11,"system":false,"resolvable":true,"resolved":false,"author":{"username":"reviewer-a"},"created_at":"2026-07-01T10:00:00.123Z","body":"renew_loan has no limit","position":{"new_path":"src/loans.py","new_line":20,"old_line":null,"head_sha":"ccc3333"}},
  {"id":12,"system":false,"resolvable":true,"resolved":false,"author":{"username":"reviewer-a"},"created_at":"2026-07-01T12:00:40.5+02:00","body":"and no test"}]},
 {"id":"d2","individual_note":true,"notes":[{"id":13,"system":true,"author":{"username":"author"},"created_at":"2026-07-01T09:00:00.000Z","body":"added 1 commit"}]}]
[{"id":"d3","individual_note":true,"notes":[{"id":14,"system":false,"resolvable":false,"resolved":false,"author":{"username":"reviewer-b"},"created_at":"2026-07-02T08:00:00.999Z","body":"Please update the README."}]},
 {"id":"d4","individual_note":false,"notes":[{"id":15,"system":false,"resolvable":true,"resolved":true,"author":{"username":"reviewer-a"},"created_at":"2026-06-30T08:00:00.000Z","body":"resolved one","position":{"new_path":"src/db.py","new_line":4}}]}]
JSON
: >"$LOG"
run "$BASH" "$S/fetch-mr-discussions.sh" acme/sub/app 3 gitlab.test
assert_eq 0 "$rc" "mr: exit 0 ($err)"
assert_eq 2 "$(grep -c -- '--hostname gitlab.test' "$LOG")" "mr: every glab api call goes to the given host"
assert_eq "d1,d3,d4" "$(j '[.threads[].id]|join(",")')" "mr: both pages joined, system-only discussion dropped"
assert_eq "2026-07-01T10:00:00Z 2026-07-01T10:00:40Z" "$(j '.threads[0].comments | map(.createdAt) | join(" ")')" "mr: timestamps normalised to UTC (fraction dropped, +02:00 applied)"
assert_eq "src/loans.py 20 false" "$(j '.threads[0] | "\(.path) \(.line) \(.isResolved)"')" "mr: position and resolved"
assert_eq "true null" "$(j '"\(.threads[2].isResolved) \(.threads[1].path)"')" "mr: resolved thread, note without a line"
assert_eq "author feature/loans 3" "$(j '.pr | "\(.author) \(.headRefName) \(.number)"')" "mr: MR fields"
assert_contains "$(cat "$LOG")" "projects/acme%2Fsub%2Fapp/merge_requests/3/discussions" "mr: project path URL-encoded"
case "$(cat "$LOG")" in *WRITE*) fail "mr: a remote write was attempted" ;; *) pass ;; esac
last="$(printf '%s' "$out" | "$BASH" "$S/last-review-only.sh")"
assert_eq "reviewer-b 14 3" "$(jq -r '"\(.author) \(.inline[0].id) \(.ignoredReviewerItems)"' <<<"$last")" "mr: last-only picks the newest note (fractional timestamps)"
run "$BASH" "$S/fetch-mr-discussions.sh" acme 3
assert_eq 64 "$rc" "mr: project without a group rejected"
touch "$FIX/discussions.fail"
run "$BASH" "$S/fetch-mr-discussions.sh" acme/sub/app 3
[ "$rc" -ne 0 ] && [ -z "$out" ] && pass || fail "mr: a glab failure fails closed (rc=$rc)"

# ---------- static read-only check ----------
forbidden='(gh|glab)[[:space:]]+(pr|mr)[[:space:]]+(comment|review|merge|note|approve|update|create)|-X[[:space:]]*(POST|PUT|PATCH|DELETE)|--method|--input|mutation[[:space:]]*[({]|git[[:space:]]+(push|checkout|switch|commit|reset|rebase|stash)'
if grep -En "$forbidden" "$S"/*.sh >/dev/null; then fail "a script contains a remote-write or branch-changing command"; else pass; fi

finish
