---
paths: [.claude-plugin/**, README.md]
owner: @mateuszciolkowski
status: accepted
date: 2026-12-06
---

# ADR 0009 — The project is named mc-groundkeeper

## Context

The plugin shipped under the working name `ai-native-repo` (OQ-1). The name is the plugin namespace: users type it in every command (`/<name>:setup`, `/<name>:audit`, `/<name>:evolve`) and it is the GitHub repository name. The descriptive candidates were taken in this niche (`agentready`, `agentrig`) or collided with agent tooling (`agentool`).

## Decision

The project, plugin and marketplace are named `mc-groundkeeper`, published at `github.com/mateuszciolkowski/mc-groundkeeper`. A groundkeeper prepares the ground and keeps it in shape, which is what the kit does for a repo; the `mc-` prefix is the author's skill family. "AI-native repository" stays the description.

## Alternative considered

Keep `ai-native-repo`: descriptive but long and generic. `trellis`, `seedbed`, `agentbed`: crowded or weaker fit.

## Consequences

- Commands are `/mc-groundkeeper:setup`, `/mc-groundkeeper:audit`, `/mc-groundkeeper:evolve`.
- Historical design docs under `docs/superpowers/` keep the working name.
- **Guardrail:** `tests/plugin/manifest.test.mjs` checks the manifests; generator snapshots pin the command name in generated files.
