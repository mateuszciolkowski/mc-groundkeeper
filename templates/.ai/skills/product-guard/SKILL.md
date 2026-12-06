---
name: product-guard
description: Use when about to change anything a user sees (UI, colours, layout, copy, components, styles) or to add a user-facing feature, and when a request names a colour, font, style or feature that PRODUCT.md might not allow.
---

# Product guard

`PRODUCT.md` (path in `.ai/config.json`, `paths.product`) is the product's contract: what it is not (`## Non-goals`) and how it looks (`## Look & feel` → `### Tone`, `### Tokens`, `### Typography`, `### Components`, `### Never`). Code and `PRODUCT.md` never disagree after your commit: either the code follows `PRODUCT.md`, or `PRODUCT.md` is changed on purpose, in the same commit, with the reason.

You never ask mid-task. You decide by the table below, record, and report the conflict in your final message.

## Before the change

Read `## Non-goals` and the whole `## Look & feel`. List every rule the change touches.

A missing section (`## Non-goals`, `## Look & feel` or any of its subsections) means no constraint is recorded there; nothing to violate. When your UI change establishes a look (first colours, fonts, components), add the missing section or subsection to `PRODUCT.md` in the same change, listing what you introduced (colours as named tokens).

## Conflict → what you do

| Situation | Do |
|---|---|
| A colour, size or font you picked is not in `### Tokens` / `### Typography` | Use the nearest existing token instead. |
| The user explicitly asks for a look that breaks `### Tokens`, `### Components` or `### Never` | Treat it as an intended product change: add a named token to `### Tokens` (`- --color-accent: #FF6600 (Borrow button, requested <date>)`), use the token in code (`var(--color-accent)`), and rewrite every `### Never` / `### Components` line it now contradicts so the file is consistent again. Same commit; reason in the commit body. |
| The request is a feature listed in `## Non-goals` | Do not build it. Add an open question per `capture-decision` (`docs/open-questions.md`, all fields; interim decision: not built). Leave `## Non-goals` unchanged. |
| The user explicitly states the scope changed ("we now do payments") | Build it; move the item from `## Non-goals` to `## Scope` in the same commit and record the decision with `capture-decision`. |

Never ship a raw hex, ad-hoc font or off-token value in code, and never leave an "exception" line that contradicts a rule still standing in `PRODUCT.md`.

## After the change

Re-read the diff against `## Look & feel`. If `.ai/guards.txt` maps the changed paths to `PRODUCT.md`, update it for real when the product changed; use a `Docs-Unchanged:` trailer only when every line of `PRODUCT.md` is still true. In your final message, name each rule the request conflicted with and what you did. `finish-task` lists it under `## Assumptions made without asking`.

## Rationalizations

| Thought | Reality |
|---|---|
| "The user asked for it, so a raw hex is fine" | Asked for the look, not for a broken contract. Make it a token and update the rules. |
| "Changing a token is bigger than the request" | Add a new token; existing ones stay. |
| "An 'exception' note is more honest than editing the rule" | Two contradicting rules tell the next agent nothing. Rewrite the rule. |
| "It's only a convention, not safety" | It is the product owner's written decision. Follow it or change it visibly. |

Never push or open a PR/MR without the user's explicit confirmation in that moment.
