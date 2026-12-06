# Ratchet baselines

Each `<name>.tsv` here records the known findings of one checker (`make ratchet`).

- Format: one line per finding, sorted, `path<TAB>rule-and-message` (line and column numbers are stripped so edits elsewhere in a file do not break the baseline).
- Baselines only shrink. When a finding is fixed, run `make ratchet-update` to lock the gain in.
- Growth (new lines, or more suppression markers such as `noqa` / `@ts-ignore`) is blocked in CI unless a human sets the `ratchet-approved` label on the PR/MR.
- Agents never regenerate a baseline to make it grow. Fix the finding instead.
