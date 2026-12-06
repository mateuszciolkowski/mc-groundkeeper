#!/usr/bin/env bash
# Fetch every piece of review feedback on a GitHub PR. Read-only (GET and
# GraphQL queries only).
#
# usage: fetch-review-threads.sh OWNER/REPO PR_NUMBER [HOST]
#   HOST: "host" from check-pr-context.sh (default github.com; GitHub Enterprise needs it)
# stdout: {pr:{number,url,headRefName,author},
#          threads:[{id,isResolved,isOutdated,path,line,originalLine,truncated,
#                    comments:[{id,author,association,createdAt,body,reviewId,commitOid}]}],
#          reviews:[{id,author,association,submittedAt,state,body,commitOid}],
#          conversation:[{id,author,association,createdAt,body}]}
# Logins are normalised without the "[bot]" suffix, so REST and GraphQL agree.
# reviewId on a thread comment is the id of the review it was submitted with.
set -euo pipefail

if [[ $# -lt 2 || $# -gt 3 ]]; then echo "usage: fetch-review-threads.sh OWNER/REPO PR_NUMBER [HOST]" >&2; exit 64; fi
repository="$1"; pr_number="$2"; host="${3:-github.com}"
[[ "$host" =~ ^[A-Za-z0-9.:-]+$ ]] || { echo "HOST must be a host name" >&2; exit 64; }
repo_re='^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'
[[ "$repository" =~ $repo_re ]] || { echo "repository must be OWNER/REPO" >&2; exit 64; }
[[ "$pr_number" =~ ^[0-9]+$ ]] || { echo "PR_NUMBER must be digits" >&2; exit 64; }
owner="${repository%%/*}"; name="${repository#*/}"
for tool in gh jq; do
  command -v "$tool" >/dev/null 2>&1 || { echo "$tool is not installed" >&2; exit 69; }
done

read -r -d '' query <<'GRAPHQL' || true
query($owner: String!, $name: String!, $number: Int!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      number
      url
      headRefName
      author { login }
      reviewThreads(first: 100, after: $endCursor) {
        pageInfo { hasNextPage endCursor }
        nodes {
          id
          isResolved
          isOutdated
          path
          line
          originalLine
          comments(first: 100) {
            pageInfo { hasNextPage }
            nodes {
              id
              body
              createdAt
              authorAssociation
              author { login }
              commit { oid }
              pullRequestReview { databaseId }
            }
          }
        }
      }
    }
  }
}
GRAPHQL

# --paginate prints one JSON document per page; --slurpfile collects them (no gh --slurp, which needs gh >= 2.48).
# Temp files instead of --argjson: a large PR would exceed the argument size limit.
tmp="$(mktemp -d "${TMPDIR:-/tmp}/fetch-review.XXXXXX")"
trap 'rm -rf "$tmp"' EXIT
gh api --hostname "$host" graphql --paginate -f query="$query" -f owner="$owner" -f name="$name" -F number="$pr_number" >"$tmp/pages"
gh api --hostname "$host" "repos/$repository/pulls/$pr_number/reviews?per_page=100" --paginate >"$tmp/reviews"
gh api --hostname "$host" "repos/$repository/issues/$pr_number/comments?per_page=100" --paginate >"$tmp/conversation"

jq -cn --slurpfile pages "$tmp/pages" --slurpfile reviews "$tmp/reviews" --slurpfile conversation "$tmp/conversation" '
def who: (. // "ghost") | sub("\\[bot\\]$"; "");
($pages[0].data.repository.pullRequest // error("pull request not found")) as $pr
| { pr: { number: $pr.number, url: $pr.url, headRefName: $pr.headRefName, author: ($pr.author.login | who) },
    threads: [ $pages[].data.repository.pullRequest.reviewThreads.nodes[]
      | { id, isResolved, isOutdated, path, line, originalLine, truncated: .comments.pageInfo.hasNextPage,
          comments: [ .comments.nodes[] | { id, author: (.author.login | who), association: .authorAssociation,
            createdAt, body, reviewId: (.pullRequestReview.databaseId // null), commitOid: (.commit.oid // null) } ] } ],
    reviews: [ ($reviews | add // [])[] | select(.state != "PENDING" and ((.body // "") | test("\\S")))
      | { id, author: (.user.login | who), association: .author_association, submittedAt: .submitted_at,
          state, body, commitOid: (.commit_id // null) } ],
    conversation: [ ($conversation | add // [])[]
      | { id, author: (.user.login | who), association: .author_association, createdAt: .created_at, body } ] }'
