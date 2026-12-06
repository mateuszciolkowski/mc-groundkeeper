#!/usr/bin/env bash
# Keep only the newest reviewer feedback from fetch-review-threads.sh or
# fetch-mr-discussions.sh output.
#
# usage: fetch-review-threads.sh OWNER/REPO PR | last-review-only.sh
#        last-review-only.sh fetched.json
# stdout: {author, at, reviews:[], inline:[], conversation:[],
#          ignoredReviewerItems, prAuthorRepliesLater, empty}
#
# One submission = the newest reviewer item plus everything submitted with it:
# items sharing its review id (GitHub review body + inline comments). Items
# without a review id (GitLab notes, PR conversation comments) batch with
# items by the same author within LAST_REVIEW_WINDOW_SECONDS (default 300).
# The newest item is taken from reviews, line comments, GitLab notes and
# review-report marker comments (any author); plain PR conversation comments
# count only when none of those exist.
set -euo pipefail

[[ $# -le 1 ]] || { echo "usage: last-review-only.sh [fetched.json]" >&2; exit 64; }
command -v jq >/dev/null 2>&1 || { echo "jq is not installed" >&2; exit 69; }
window="${LAST_REVIEW_WINDOW_SECONDS:-300}"
[[ "$window" =~ ^[0-9]+$ ]] || { echo "LAST_REVIEW_WINDOW_SECONDS must be digits" >&2; exit 64; }

# Timestamps: Z, fractional seconds and any +HH:MM / -HH:MM offset are converted to epoch seconds.
jq --argjson window "$window" '
def epoch: (capture("^(?<d>[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2})(\\.[0-9]+)?(?<z>Z|[+-][0-9]{2}:?[0-9]{2})$")
              // error("unreadable timestamp: \(.)")) as $m
  | ($m.d + "Z" | fromdateiso8601)
    - (if $m.z == "Z" then 0
       else $m.z | (if startswith("-") then -1 else 1 end) * ((.[1:3] | tonumber) * 3600 + (.[-2:] | tonumber) * 60) end);
def marker: (.body // "") | startswith("<!-- review-report v1");
.pr.author as $prAuthor
| ( [ .threads[]? as $t | $t.comments[]?
      | { kind: "thread", threadId: $t.id, isResolved: $t.isResolved, path: $t.path,
          line: ($t.line // $t.originalLine), id, reviewId: (.reviewId // null), author, ts: .createdAt, body } ]
  + [ .reviews[]? | { kind: "review", id, reviewId: .id, author, state, ts: .submittedAt, body } ]
  + [ .conversation[]? | { kind: "comment", id, reviewId: null, author, ts: .createdAt, body } ]
  | map(. + { t: (.ts | epoch) }) ) as $all
# A review report (marker comment) is reviewer feedback even when the PR author posted it.
| ($all | map(select(.author != $prAuthor or marker))) as $fromReviewers
# Reviews, line comments, GitLab notes and review reports outrank plain conversation comments (often CI bots).
| ($fromReviewers | map(select(.kind != "comment" or marker))) as $primary
| if ($fromReviewers | length) == 0 then
    { author: null, at: null, reviews: [], inline: [], conversation: [],
      ignoredReviewerItems: 0, prAuthorRepliesLater: 0, empty: true }
  else
    (if ($primary | length) > 0 then $primary else $fromReviewers end | max_by(.t)) as $newest
    | ( $fromReviewers
        | map(select(if $newest.reviewId != null then .reviewId == $newest.reviewId
                     else .reviewId == null and .author == $newest.author and ((.t - $newest.t) | fabs) <= $window end))
        | sort_by(.t) ) as $batch
    | { author: $newest.author,
        at: $newest.ts,
        reviews: ($batch | map(select(.kind == "review") | del(.t))),
        inline: ($batch | map(select(.kind == "thread") | del(.t))),
        conversation: ($batch | map(select(.kind == "comment") | del(.t))),
        ignoredReviewerItems: (($fromReviewers | length) - ($batch | length)),
        prAuthorRepliesLater: ($all | map(select(.author == $prAuthor and (marker | not) and .t > $newest.t)) | length),
        empty: false }
  end
' "${1:--}"
