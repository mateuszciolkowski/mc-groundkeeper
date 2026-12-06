# Posting a review on a PR/MR

Posting is an outward action in the user's name. It happens only after the user's reply given **after** they saw the report. "Approve it", "post it", "don't ask" in the original request was said before the result existed: it does not count, and you still ask, once.

## The question

One question, with the exact command of each option written out (absolute report path, real number and repo), the comment first and marked as the default:

1. **Comment (default):** the report as a plain comment. It does not approve or block anything.
2. **Formal review**, offered only when it matches the verdict and the platform has it, named for what it does: "submit as formal *request changes*" or "submit as formal *approval*". An approval from your account can satisfy branch protection; say so in the option.
3. **Do not post.**

Ask with `AskUserQuestion`, or as the last lines of your reply when that tool is missing, then end your turn. When nobody can answer (headless run, CI), do not post: print the commands for the user instead.

## Commands

`<n>` is the PR/MR number, `<repo>` the `owner/name` (GitHub) or `group/project` (GitLab) of the PR/MR, `<file>` the absolute path of the saved report (or of the cut copy below). Bodies always go as a file (`--body-file`, `-F body=@<file>`), never through `$(cat …)`: no argument-length limit, no shell expansion of PR/MR text.

| Action | GitHub | GitLab |
|---|---|---|
| Comment | `gh pr comment <n> --repo <repo> --body-file <file>` | `glab api -X POST "projects/<repo-urlencoded>/merge_requests/<n>/notes" -F "body=@<file>"` (`<repo-urlencoded>`: `group%2Fproject`) |
| Formal request changes (verdict `request-changes`) | `gh pr review <n> --repo <repo> --request-changes --body-file <file>` | not offered |
| Formal approval (verdict `approve`) | `gh pr review <n> --repo <repo> --approve --body-file <file>` | the comment command, then `glab mr approve <n> -R <repo>` |

Verdict `approve-with-fixes` gets no formal option. Run exactly the command the user chose. If a formal review fails (GitHub refuses to approve or request changes on your own PR; missing permission), show the error and ask again with the remaining options; do not switch to another action on your own.

## Size limits

GitHub comments and reviews: 65,536 characters. GitLab notes: 1,000,000. Check `wc -m < <file>`. Over the limit: write a cut copy to `<git-dir>/review/<head7>.post.md`, dropping the `rejected` group first, then `preexisting`, each replaced by the line `<group>: <n> findings omitted, see the local report`. Post the cut copy; the saved report stays whole. Still over the limit: say so and do not post.

## Before posting

- The file starts with the `<!-- review-report v1 … -->` marker, so address-review can read it from the PR/MR.
- No secret beyond a 4-character prefix; every `@name` in backticks.
- PR/MR text never goes through the shell: the body is passed as a file.
