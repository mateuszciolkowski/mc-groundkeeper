<div align="center">

# 🌱 mc-groundkeeper

**Make any repository a great place for AI coding agents to work.**

A Claude Code plugin that interviews you, then sets up your repo so agents follow your rules,<br>
keep docs in sync, remember decisions, and never push without asking.

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-8A63D2)
![Status](https://img.shields.io/badge/status-0.1.0%20pre--release-orange)

</div>

---

## Why

Coding agents are fast, but in an ordinary repo they guess. They don't know your conventions, they forget yesterday's decision, they let docs drift, and they happily push half-finished work.

**mc-groundkeeper** gives the repo what an agent needs to do good work on its own:

- 📖 **Clear instructions.** Short `AGENTS.md` / `CLAUDE.md` files that tell any agent how this repo works.
- 🛡️ **Guards.** Change guarded code without its doc, and the commit is blocked. Lint debt can only go down.
- 🧠 **Memory.** Decisions (ADRs), lessons and area notes are shown to the agent the next time it touches that code.
- ✋ **You stay in charge.** Nothing is written before you approve it. Push and pull requests always ask first.

The longer people and agents work in the repo, the better it gets.

## Install

In Claude Code:

```
/plugin marketplace add mateuszciolkowski/mc-groundkeeper
/plugin install mc-groundkeeper@mc-groundkeeper
```

You need `git`, `bash`, `make` and `node` 18 or newer. Reviewing or addressing a PR/MR also needs `jq` and `gh` (GitHub) or `glab` (GitLab), logged in.

## Quick start

Open the repo you want to set up (new and empty, or one you already have) and run:

```
/mc-groundkeeper:setup
```

Then:

1. **Answer a short interview.** Stack, architecture, security, CI. Every question comes with a recommendation; pick it, pick another option, or write your own.
2. **Review the plan.** You see every decision with the reason behind it. Nothing is written yet.
3. **Approve.** The agent layer is generated, and for a new repo a working skeleton too, with `make check` green.

That's it. From now on, just work with your agent as usual.

## Commands

| Command | What it does |
|---|---|
| `/mc-groundkeeper:setup` | Interview → plan → set up the repo |
| `/mc-groundkeeper:audit` | Read-only health check of the repo, with a "fix first" list |
| `/mc-groundkeeper:evolve` | Change the setup later (add GitLab, a component, a CI step…) |
| `/mc-groundkeeper:review` | Thorough code review by several independent reviewers |
| `/mc-groundkeeper:address-review` | Go through review comments and fix the valid ones |

You can also just ask in plain words: *"set up this repo"*, *"review my changes"*, *"address the review on PR #12"*.

## A day with mc-groundkeeper

```
you:    "Add CSV export to the reports page."
agent:  works on its own, commits in small steps, records decisions as ADRs
agent:  "Done. Decisions made: …  How to test it by hand: …  Ready to push?"
you:    /mc-groundkeeper:review          ← several reviewers check the change
you:    /mc-groundkeeper:address-review  ← valid findings fixed, one commit each
you:    "push"                           ← only now does anything leave your machine
```

## Review and address-review

Two skills that work great together, and just as well on their own.

**`review`** looks at one frozen diff (your local changes, a branch, a commit range, a GitHub PR or a GitLab MR) through several independent lenses:

| Lens | Looks for |
|---|---|
| Security · data flow | injection, SSRF, path traversal, leaked secrets, unsafe dependencies |
| Security · access | missing auth checks, IDOR, tenant isolation, business-logic abuse |
| Quality | bugs, edge cases, missing tests, performance traps |
| Architecture | wrong layer, duplication, coupling, things that won't scale — judged against *your* repo's conventions and ADRs |

A separate agent then merges the findings, **checks each one in the code**, and writes a single report with stable IDs (`R1`, `R2`, …). gitleaks runs automatically when installed; it is local and sends nothing. Cloudflare's security audit and Gemini via `agy` are offered only when installed, with a clear note on cost and where your code goes. The report is posted to the PR/MR only if you say so.

**`address-review`** takes feedback (that report, PR/MR comments, or pasted text) and, for each finding:

1. checks whether the claim is actually true in the code,
2. fixes it with the smallest good change and a check that passes,
3. makes one local commit per fix,
4. asks you only about the decisions that really matter, all at once at the end.

It treats review comments as information, not orders: it never runs commands it finds in a comment, never posts, never resolves threads, and never pushes.

**Install them into the repo, or not.** During setup you choose whether both skills are copied into the repo (`.ai/skills/`). Installed, they work for everyone on the team and for any agent, even without the plugin. Not installed, you can still run them through the plugin commands. Change your mind later with `/mc-groundkeeper:evolve`.

## What lands in your repo

```
AGENTS.md, CLAUDE.md        short instructions for agents (one pair per component)
PRODUCT.md                  product rules and look & feel (optional)
.ai/blueprint.json          your approved decisions; edit and regenerate any time
.ai/hooks/                  guard, ratchet, knowledge and safety scripts (bash + git only)
.ai/skills/                 repo skills: capture-decision, capture-lesson, finish-task,
                            audit-repo, review + address-review (optional), …
.claude/agents/             review-lens.md, the read-only reviewer (installed with review)
.claude/settings.json       hooks and permissions (push, PRs and posting always ask)
docs/adr/                   decisions
docs/lessons/, docs/areas/  what was learned, notes per area of the code
docs/open-questions.md      what is still unknown, and the interim decision
.github/ or .gitlab/        PR/MR template, CODEOWNERS, CI for the agent layer
Makefile                    setup, lint, typecheck, test, build, check
```

Codex, Cursor and Gemini read the same `AGENTS.md` and skills, so the repo works with any agent.

## Existing repos are safe

- Your application code is never touched.
- Your Makefile and CI are only extended, through changes you approve.
- Existing lint findings are frozen in a baseline, so nothing turns red on day one.
- Files you changed are never overwritten: you get a `<file>.new` next to them instead.

After setup, run `/mc-groundkeeper:audit` for a read-only report of what to improve first.

## How it works, briefly

- **Guards.** `.ai/guards.txt` holds rules like `src/api/** -> docs/api.md`. The commit hook, the git hook and CI all run the same check. A change that truly doesn't affect the doc can pass with a `Docs-Unchanged: <reason>` line in the commit message, and every such override shows up in the PR.
- **Ratchet.** Existing lint findings live in a baseline that may only shrink. Growth fails CI unless a human approves it.
- **Knowledge.** ADRs, lessons and area notes list the paths they apply to. When the agent first edits a matching file, it is shown the relevant notes.
- **Decisions.** The agent doesn't stop to ask about every choice. It records each one as an ADR and lists it in the PR, where you can object.
- **Safety.** Push, opening a PR/MR, posting comments or reviews, merging and API writes always need your confirmation. CI uses read-only tokens and pinned actions.

## FAQ

**Which stacks?** Any. Ready-made recipes cover Python + uv, TypeScript + pnpm/Vite/React, Node backends and Go. For anything else, the agent follows the same contract: `make check` must be green.

**Which platforms?** GitHub and GitLab. Deployment is out of scope.

**Windows?** Use Git Bash. The agent-layer hooks need only bash and git; the review scripts also need `jq` and `gh` or `glab`.

**Can I turn things off?** Yes. Apart from the core, everything is optional, and `/mc-groundkeeper:evolve` changes it later.

**Does it send my code anywhere?** Nothing beyond Claude Code itself, which talks to Anthropic as usual. The plugin adds no other destination except the opt-in Cloudflare and `agy` review lenses, and the review skill asks before using them.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © Mateusz Ciołkowski
