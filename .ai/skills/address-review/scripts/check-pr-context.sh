#!/usr/bin/env bash
# Check that the current checkout is the head branch of a PR/MR and is not
# behind its remote. Read-only: runs `git fetch`, never changes a branch.
#
# usage: check-pr-context.sh [--gitlab] [PR/MR number or URL]
# stdout (exit 0): {"status":"ready","platform","host","number","url","headBranch",
#   "repository","remote","currentBranch","localHead","remoteHead","ahead"}
# No separate `auth status` pre-check: it fails when any configured host has a
# problem. A failed `pr view`/`mr view` is classified by its stderr instead.
# stderr (exit != 0): {"status":<code>,"message":...}
#   64 usage_error  69 missing_tool  10 auth_required  11 pr_not_found
#   12 detached_head  13 branch_mismatch  14 remote_fetch_failed
#   15 branch_behind  16 branch_diverged
set -euo pipefail

fail() { # code status message [extra jq args...]
  local code="$1" status="$2" message="$3"
  shift 3
  jq -cn --arg status "$status" --arg message "$message" "$@" '{status: $status, message: $message} + $ARGS.named' >&2 \
    || printf '{"status":"%s"}\n' "$status" >&2
  exit "$code"
}

platform=github
if [[ "${1:-}" == "--gitlab" ]]; then platform=gitlab; shift; fi
[[ $# -le 1 ]] || { echo '{"status":"usage_error","message":"usage: check-pr-context.sh [--gitlab] [number-or-URL]"}' >&2; exit 64; }
ref="${1:-}"
cli=gh
[[ "$platform" == gitlab ]] && cli=glab
for tool in git jq "$cli"; do
  command -v "$tool" >/dev/null 2>&1 || { printf '{"status":"missing_tool","message":"%s is not installed"}\n' "$tool" >&2; exit 69; }
done

err_file="$(mktemp "${TMPDIR:-/tmp}/check-pr.XXXXXX")"
trap 'rm -f "$err_file"' EXIT
view_failed() {
  if grep -qiE 'auth login|authenticat|401|not logged in|token' "$err_file"; then
    fail 10 auth_required "$cli is not logged in for this host" --arg detail "$(head -c 300 "$err_file")"
  fi
  fail 11 pr_not_found "PR/MR could not be resolved" --arg detail "$(head -c 300 "$err_file")"
}

if [[ "$platform" == github ]]; then
  fields="$(gh pr view ${ref:+"$ref"} --json number,url,headRefName --jq '[.number, .url, .headRefName] | @tsv' 2>"$err_file")" || view_failed
  url_re='^https?://([^/]+)/([^/]+/[^/]+)/pull/[0-9]+/?$'
else
  json="$(glab mr view ${ref:+"$ref"} -F json 2>"$err_file")" || view_failed
  fields="$(jq -r '[.iid, .web_url, .source_branch] | @tsv' <<<"$json")" || fail 11 pr_not_found "MR fields could not be read"
  url_re='^https?://([^/]+)/(.+)/-/merge_requests/[0-9]+/?$'
fi
IFS=$'\t' read -r number url head_branch <<<"$fields" || true
[[ "$number" =~ ^[0-9]+$ && -n "$head_branch" && "$url" =~ $url_re ]] || fail 11 pr_not_found "PR/MR fields could not be read"
host="${BASH_REMATCH[1]}"
repository="${BASH_REMATCH[2]}"

current="$(git branch --show-current)"
[[ -n "$current" ]] || fail 12 detached_head "The checkout has no branch"
[[ "$current" == "$head_branch" ]] || fail 13 branch_mismatch "Current branch is not the PR/MR head branch" --arg currentBranch "$current" --arg headBranch "$head_branch"

# The head may live on a fork remote: use the branch's upstream remote, else origin.
remote="$(git config "branch.$current.remote" 2>/dev/null || true)"
[[ -n "$remote" && "$remote" != "." ]] || remote=origin

git fetch -q "$remote" "$head_branch" >/dev/null 2>&1 || fail 14 remote_fetch_failed "Could not fetch $head_branch from $remote"
local_head="$(git rev-parse HEAD)"
remote_head="$(git rev-parse FETCH_HEAD)"

if git merge-base --is-ancestor "$remote_head" "$local_head"; then
  ahead="$(git rev-list --count "$remote_head..$local_head")"
elif git merge-base --is-ancestor "$local_head" "$remote_head"; then
  fail 15 branch_behind "The remote branch has commits that are not local" --arg localHead "$local_head" --arg remoteHead "$remote_head"
else
  fail 16 branch_diverged "Local and remote branch have diverged" --arg localHead "$local_head" --arg remoteHead "$remote_head"
fi

jq -cn --arg platform "$platform" --arg host "$host" --argjson number "$number" --arg url "$url" --arg headBranch "$head_branch" \
  --arg repository "$repository" --arg remote "$remote" --arg currentBranch "$current" \
  --arg localHead "$local_head" --arg remoteHead "$remote_head" --argjson ahead "$ahead" \
  '{status: "ready", platform: $platform, host: $host, number: $number, url: $url, headBranch: $headBranch, repository: $repository,
    remote: $remote, currentBranch: $currentBranch, localHead: $localHead, remoteHead: $remoteHead, ahead: $ahead}'
