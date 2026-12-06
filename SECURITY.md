# Security

## Reporting a vulnerability

Please report privately through GitHub's private vulnerability reporting: the repository's **Security** tab → **Report a vulnerability** (TODO: enable it in the repository settings before the first release). Do not open a public issue.

We aim to acknowledge reports within a week.

## Scope

- The generator (`generator/`) and the files it writes into target repos: hook scripts, `.claude/settings.json`, CI workflows.
- Ways a generated guard or permission can be bypassed (for example a push without confirmation, or a hook that can be skipped by an agent).

Supported version: the latest release.
