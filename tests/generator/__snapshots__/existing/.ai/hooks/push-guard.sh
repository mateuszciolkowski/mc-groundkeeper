#!/usr/bin/env bash
# PreToolUse(Bash): push / PR creation / PR|MR posting / merge / PR label edits / gh|glab api writes -> ask;
# hook-bypass attempts -> deny; otherwise silent.
# Segments are separated by & ; | and newline only (line continuations are joined first).
# ASK (git push, gh pr create|comment|review|merge|edit --add-label, gh issue comment,
# glab mr create|note|approve|comment|merge|update --label, gh|glab api with a
# non-GET method or fields) runs on a coarse view: quote chars and backslashes deleted,
# word-bounded unanchored match, so wrappers, subshells and quoting cannot hide a push (a commit message
# mentioning "git push" gets a harmless ask). DENY (core.hooksPath, SKIP=, commit --no-verify/-n) runs only
# on the quote-stripped precise view, so message text is not denied; a coarse-only hooksPath/SKIP= hit asks.
# Reading core.hooksPath (no value, --get) only asks. ponytail: `gh api` is best-effort (aliases, scripts).
. "$(cd "$(dirname "$0")" && pwd)/lib.sh"
cmd="$(json_field command)"
[ -n "$cmd" ] || exit 0

W='[^[:alnum:]_-]'
sep() { tr '&;|' '\n\n\n'; }
nlbs=$'\\\n'
joined="${cmd//"$nlbs"/ }" # line continuations -> space
coarse="$(printf '%s\n' "$joined" | tr -d "'\"\\\\" | sep)"
precise="$(printf '%s' "$joined" | split_cmd | tr -d '\\' | sep)"
has() { grep -Eq "$1"; } # stdin = view; matches any segment
GITW="(^|$W)git($W|\$)"
GIT="(^|$W)git($W.*)?$W"
COMMIT="(^|$W)git( +(-[Cc] +[^ ]+|--[^ ]+( +[^- ][^ ]*)?|-[^ ]+))* +commit($W|\$)"
API="(^|$W)(gh|glab)($W.*)?${W}api($W|\$)"
BYPASS="may bypass the repo hooks (core.hooksPath / SKIP=): confirm with the user"

verdict=""
if printf '%s\n' "$precise" | grep -E "$GITW" | tr '[:upper:]' '[:lower:]' | grep -v -- '--get' |
  has 'core\.hookspath *=|core\.hookspath +[^ ]|--unset.* core\.hookspath'; then
  verdict="deny:changing core.hooksPath bypasses the repo hooks"
elif printf '%s\n' "$precise" | grep -E "$GITW" | has '(^|[[:space:]])SKIP='; then
  verdict="deny:SKIP= bypasses the repo hooks"
elif printf '%s\n' "$precise" | grep -E "$COMMIT" | has '(^| )(--no-verify|-[a-zA-Z]*n[a-zA-Z]*)( |$)'; then
  verdict="deny:git commit --no-verify / -n bypasses the repo hooks"
elif printf '%s\n' "$coarse" | has "${GIT}push($W|\$)" ||
  printf '%s\n' "$coarse" | has "(^|$W)gh($W.*)?${W}pr($W.*)?${W}(create|comment|review)($W|\$)" ||
  printf '%s\n' "$coarse" | has "(^|$W)gh($W.*)?${W}issue($W.*)?${W}comment($W|\$)" ||
  printf '%s\n' "$coarse" | has "(^|$W)glab($W.*)?${W}mr($W.*)?${W}(create|note|approve|comment)($W|\$)"; then
  verdict="ask:push / PR creation / posting needs explicit user confirmation"
elif printf '%s\n' "$coarse" | has "(^|$W)gh($W.*)?${W}pr($W.*)?${W}merge($W|\$)|(^|$W)glab($W.*)?${W}mr($W.*)?${W}merge($W|\$)" ||
  printf '%s\n' "$coarse" | has "(^|$W)gh($W.*)?${W}pr($W.*)?${W}edit($W.*)? --add-label|(^|$W)glab($W.*)?${W}mr($W.*)?${W}update($W.*)? --(un)?label|ratchet-approved" ||
  printf '%s\n' "$coarse" | grep -E "$API" | tr '[:upper:]' '[:lower:]' | grep -vE -- ' (-x *|--method[ =]*)get( |$)' |
    has ' (-x *|--method[ =]*)(post|put|patch|delete)( |$)| (-f|--field|--raw-field|--input)([ =]|$)| -f[^ ]'; then
  verdict="ask:merge, PR/MR label edits and API writes need explicit user confirmation"
elif printf '%s\n' "$coarse" | tr '[:upper:]' '[:lower:]' | has 'core\.hookspath|(^|[[:space:]])skip='; then
  verdict="ask:$BYPASS"
fi
case "$verdict" in
  deny:*) emit_perm deny "${verdict#deny:}" ;;
  ask:*) emit_perm ask "${verdict#ask:}" ;;
esac
exit 0
