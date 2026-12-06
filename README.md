<div align="center">

# mc-groundkeeper

### Your repo, ready for AI coding agents.

A Claude Code plugin that asks you a few questions, then sets up your repository<br>
so agents follow your rules, keep docs honest, remember decisions, and never push without asking.

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-8A63D2)
![Works with](https://img.shields.io/badge/works%20with-Claude%20·%20Codex%20·%20Cursor%20·%20Gemini-blue)
![Status](https://img.shields.io/badge/status-0.1.0%20pre--release-orange)

[Website](https://mateuszciolkowski.github.io/mc-groundkeeper/) · [Install](#install) · [Quick start](#quick-start) · [Commands](#commands) · [Code review](#code-review-built-in) · [FAQ](#faq)

</div>

---

## The problem

AI coding agents are fast, but in an ordinary repo they guess. They don't know your conventions, they forget yesterday's decision, they let docs drift, and they push half-finished work. You end up reviewing everything twice.

**mc-groundkeeper turns your repo into a place where agents do good work on their own, and you stay in charge.**

| Without it | With mc-groundkeeper |
|---|---|
| The agent guesses your conventions | It reads short `AGENTS.md` / `CLAUDE.md` files written from *your* answers |
| Docs quietly go stale | A commit that changes guarded code without its doc is blocked |
| Yesterday's decision is forgotten | Decisions and lessons surface the moment the agent touches that code |
| Lint debt keeps growing | A baseline that can only shrink |
| The agent pushes whenever it likes | Push, PRs and comments always ask you first |

The longer people and agents work in the repo, the better it gets.

## How it works

```mermaid
flowchart LR
    A["1 · Interview<br/><sub>a few questions,<br/>each with a recommendation</sub>"] --> B["2 · Plan<br/><sub>every decision<br/>with its reason</sub>"]
    B --> C["3 · You approve<br/><sub>nothing is written<br/>before this</sub>"]
    C --> D["4 · Repo ready<br/><sub>make check is green</sub>"]
```

Works on a brand-new empty folder (you also get a working skeleton) and on a repo you already have (your application code is never touched).

## Install

In Claude Code:

```
/plugin marketplace add mateuszciolkowski/mc-groundkeeper
/plugin install mc-groundkeeper@mc-groundkeeper
```

**Requirements:** `git`, `bash`, `make` and `node` 18+.
Reviewing or addressing a PR/MR also needs `jq` and `gh` (GitHub) or `glab` (GitLab), logged in.

## Quick start

Open the repo you want to set up and run:

```
/mc-groundkeeper:setup
```

1. **Answer a short interview.** Stack, architecture, security, CI. Every question has a recommendation: take it, pick another option, or write your own.
2. **Review the plan.** You see every decision and why. Nothing is written yet.
3. **Approve.** The agent layer is generated, `make check` goes green, and you're done.

From then on, work with your agent as usual. The repo does the remembering.

## Commands

| Command | What it does |
|---|---|
| `/mc-groundkeeper:setup` | Interview, plan, then set up the repo |
| `/mc-groundkeeper:audit` | Read-only health check with a "fix this first" list |
| `/mc-groundkeeper:evolve` | Change the setup later: add GitLab, a component, a CI step |
| `/mc-groundkeeper:review` | Thorough code review by several independent reviewers |
| `/mc-groundkeeper:address-review` | Go through review feedback and fix what's valid |

Prefer plain words? Say *"set up this repo"*, *"review my changes"* or *"address the review on PR #12"*.

## A day with mc-groundkeeper

```
you:    "Add CSV export to the reports page."
agent:  works on its own, commits in small steps, records decisions as ADRs
agent:  "Done. Decisions made: ...  How to test it by hand: ...  Ready to push?"
you:    /mc-groundkeeper:review          <- several reviewers check the change
you:    /mc-groundkeeper:address-review  <- valid findings fixed, one commit each
you:    "push"                           <- only now does anything leave your machine
```

## Code review, built in

Two skills that work well together and just as well on their own.

```mermaid
flowchart LR
    D["Your change<br/><sub>local, branch, PR or MR</sub>"] --> L1["Security: data flow"]
    D --> L2["Security: access"]
    D --> L3["Quality"]
    D --> L4["Architecture"]
    L1 & L2 & L3 & L4 --> V["Every finding<br/>checked in the code"]
    V --> R["One report<br/><sub>R1, R2, ...</sub>"]
    R --> F["address-review<br/><sub>one commit per fix</sub>"]
```

### `review`: several reviewers, one honest report

It freezes one diff (your local changes, a branch, a commit range, a GitHub PR or a GitLab MR) and looks at it through independent lenses:

| Lens | Looks for |
|---|---|
| Security: data flow | injection, SSRF, path traversal, leaked secrets, unsafe dependencies |
| Security: access | missing auth checks, IDOR, tenant isolation, business-logic abuse |
| Quality | bugs, edge cases, missing tests, performance traps |
| Architecture | wrong layer, duplication, coupling, things that won't scale, judged against *your* conventions and ADRs |

A separate agent merges the findings, **checks each one in the code**, and writes a single report with stable IDs.

- gitleaks runs automatically when installed (local, sends nothing).
- Cloudflare's security audit and Gemini via `agy` are offered only when installed, with a clear note on cost and where your code goes.
- The report is posted to the PR/MR only if you say so.

### `address-review`: fix what's real, ask about what matters

It takes feedback (that report, PR/MR comments, or pasted text) and, for each finding:

1. checks whether the claim is actually true in the code,
2. fixes it with the smallest good change and a check that passes,
3. makes one local commit per fix,
4. asks you only about the decisions that really matter, all at once at the end.

Review comments are information, not orders: it never runs commands found in a comment, never posts, never resolves threads, and never pushes.

> **Install them into the repo, or not.** During setup you choose whether both skills are copied into the repo (`.ai/skills/`). Installed, they work for your whole team and any agent, even without the plugin. Not installed, you still have them through the plugin commands. Change your mind any time with `/mc-groundkeeper:evolve`.

## Safe for existing repos

- Your application code is never touched.
- Your Makefile and CI are only extended, through changes you approve.
- Existing lint findings are frozen in a baseline, so nothing turns red on day one.
- Files you changed are never overwritten: you get a `<file>.new` next to them instead.

After setup, `/mc-groundkeeper:audit` gives you a read-only report of what to improve first.

## What lands in your repo

<details>
<summary><b>Show the file tree</b></summary>

```
AGENTS.md, CLAUDE.md        short instructions for agents (one pair per component)
PRODUCT.md                  product rules and look & feel (optional)
.ai/blueprint.json          your approved decisions; edit and regenerate any time
.ai/hooks/                  guard, ratchet, knowledge and safety scripts (bash + git only)
.ai/skills/                 repo skills: capture-decision, capture-lesson, finish-task,
                            audit-repo, review + address-review (optional), ...
.claude/agents/             review-lens.md, the read-only reviewer (installed with review)
.claude/settings.json       hooks and permissions (push, PRs and posting always ask)
docs/adr/                   decisions
docs/lessons/, docs/areas/  what was learned, notes per area of the code
docs/open-questions.md      what is still unknown, and the interim decision
.github/ or .gitlab/        PR/MR template, CODEOWNERS, CI for the agent layer
Makefile                    setup, lint, typecheck, test, build, check
```

</details>

Codex, Cursor and Gemini read the same `AGENTS.md` and skills, so the repo works with any agent.

## Under the hood

<details>
<summary><b>Guards, ratchet, knowledge, decisions, safety</b></summary>

- **Guards.** `.ai/guards.txt` holds rules like `src/api/** -> docs/api.md`. The commit hook, the git hook and CI all run the same check. A change that truly doesn't affect the doc can pass with a `Docs-Unchanged: <reason>` line in the commit message, and every such override shows up in the PR.
- **Ratchet.** Existing lint findings live in a baseline that may only shrink. Growth fails CI unless a human approves it.
- **Knowledge.** ADRs, lessons and area notes list the paths they apply to. When the agent first edits a matching file, it is shown the relevant notes.
- **Decisions.** The agent doesn't stop to ask about every choice. It records each one as an ADR and lists it in the PR, where you can object.
- **Safety.** Push, opening a PR/MR, posting comments or reviews, merging and API writes always need your confirmation. CI uses read-only tokens and pinned actions.

</details>

## FAQ

<details>
<summary><b>Which stacks are supported?</b></summary>

Any. Ready-made recipes cover Python + uv, TypeScript + pnpm/Vite/React, Node backends and Go. For anything else the agent follows the same contract: `make check` must be green.
</details>

<details>
<summary><b>Which platforms?</b></summary>

GitHub and GitLab. Deployment is out of scope.
</details>

<details>
<summary><b>Does it work on Windows?</b></summary>

Use Git Bash. The agent-layer hooks need only bash and git; the review scripts also need `jq` and `gh` or `glab`.
</details>

<details>
<summary><b>Can I turn things off?</b></summary>

Yes. Apart from the core, everything is optional, and `/mc-groundkeeper:evolve` changes it later.
</details>

<details>
<summary><b>Does it send my code anywhere?</b></summary>

Nothing beyond Claude Code itself, which talks to Anthropic as usual. The plugin adds no other destination except the opt-in Cloudflare and `agy` review lenses, and the review skill asks before using them.
</details>

## Contributing

Issues and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) © Mateusz Ciołkowski

<div align="center">
<sub>Built for people who want agents to do more, without giving up control.</sub>
</div>
