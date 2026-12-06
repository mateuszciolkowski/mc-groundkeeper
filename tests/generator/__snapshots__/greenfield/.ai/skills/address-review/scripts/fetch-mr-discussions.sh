#!/usr/bin/env bash
# Fetch every discussion on a GitLab MR in the same shape as
# fetch-review-threads.sh. Read-only (GET only).
#
# usage: fetch-mr-discussions.sh GROUP/PROJECT MR_IID [HOST]
#   HOST: "host" from check-pr-context.sh --gitlab (default: glab's own default host)
#   GROUP/PROJECT is the project path (subgroups allowed), e.g. "repository"
#   from check-pr-context.sh --gitlab.
# stdout: {pr:{number,url,headRefName,author},
#          threads:[{id,isResolved,isOutdated:null,path,line,originalLine,truncated:false,
#                    comments:[{id,author,association:null,createdAt,body,reviewId:null,commitOid}]}],
#          reviews:[], conversation:[]}
# Every non-system discussion is a thread; path and line are null when it is
# not on a diff line. Timestamps are converted to UTC, YYYY-MM-DDTHH:MM:SSZ
# (fractional seconds dropped, +HH:MM/-HH:MM offsets applied).
set -euo pipefail

if [[ $# -lt 2 || $# -gt 3 ]]; then echo "usage: fetch-mr-discussions.sh GROUP/PROJECT MR_IID [HOST]" >&2; exit 64; fi
project="$1"; iid="$2"; host="${3:-}"
[[ -z "$host" || "$host" =~ ^[A-Za-z0-9.:-]+$ ]] || { echo "HOST must be a host name" >&2; exit 64; }
project_re='^[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)+$'
[[ "$project" =~ $project_re ]] || { echo "project must be GROUP/PROJECT" >&2; exit 64; }
[[ "$iid" =~ ^[0-9]+$ ]] || { echo "MR_IID must be digits" >&2; exit 64; }
for tool in glab jq; do
  command -v "$tool" >/dev/null 2>&1 || { echo "$tool is not installed" >&2; exit 69; }
done
encoded="${project//\//%2F}"

tmp="$(mktemp -d "${TMPDIR:-/tmp}/fetch-mr.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT
glab api ${host:+--hostname "$host"} "projects/$encoded/merge_requests/$iid" >"$tmp/mr"
# --paginate prints one JSON array per page; --slurpfile + add joins them.
glab api ${host:+--hostname "$host"} --paginate "projects/$encoded/merge_requests/$iid/discussions?per_page=100" >"$tmp/discussions"

jq -cn --slurpfile mr "$tmp/mr" --slurpfile pages "$tmp/discussions" '
def ts: (capture("^(?<d>[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2})(\\.[0-9]+)?(?<z>Z|[+-][0-9]{2}:?[0-9]{2})$")
            // error("unreadable timestamp: \(.)")) as $m
  | ($m.d + "Z" | fromdateiso8601)
    - (if $m.z == "Z" then 0
       else $m.z | (if startswith("-") then -1 else 1 end) * ((.[1:3] | tonumber) * 3600 + (.[-2:] | tonumber) * 60) end)
  | todate;
$mr[0] as $m
| { pr: { number: $m.iid, url: $m.web_url, headRefName: $m.source_branch, author: $m.author.username },
    threads: [ ($pages | add // [])[]
      | (.notes | map(select(.system | not))) as $notes
      | select($notes | length > 0)
      | { id, isOutdated: null, truncated: false,
          isResolved: (($notes | map(select(.resolvable)) | length) > 0 and ($notes | map(select(.resolvable)) | all(.resolved))),
          path: ($notes[0].position.new_path // $notes[0].position.old_path // null),
          line: ($notes[0].position.new_line // null),
          originalLine: ($notes[0].position.old_line // null),
          comments: [ $notes[] | { id, author: .author.username, association: null, createdAt: (.created_at | ts), body,
            reviewId: null, commitOid: (.position.head_sha // null) } ] } ],
    reviews: [], conversation: [] }'
