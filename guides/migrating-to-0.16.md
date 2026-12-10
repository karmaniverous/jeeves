---
title: Migrating to 0.16.0
---

# Migrating to 0.16.0

0.16.0 regroups the skills this package ships and renames three of them. No library API changes. Hosts pick up the new wiring the next time `jeeves skills install` runs (`jeeves install` and `jeeves update` run it).

## Skill folders

`skills/` now holds three groups, by where a skill can run:

| Folder | Skills | Wired on |
| --- | --- | --- |
| `skills/general/` | `jeeves-aws-ssm`, `jeeves-coding`, `jeeves-platform`, `jeeves-pull-requests`, `jeeves-specs` | every instance; also copied into the Claude plugin |
| `skills/openclaw/` | `jeeves-cli` | every instance |
| `skills/self-hosted/` | `jeeves-onboarding` | self-hosted instances only |

`skills-self-hosted/` is gone. `jeeves skills install` now wires each group as its own `skills.load.extraDirs` entry: `skills/general` and `skills/openclaw` in managed mode, plus `skills/self-hosted` in self-hosted mode. It replaces the 0.15 entries in place: `…/jeeves/skills` becomes `skills/general` and `skills/openclaw`, and `…/jeeves/skills-self-hosted` becomes `skills/self-hosted`. Run it once after upgrading. Until then, a managed instance's old `…/jeeves/skills` entry would also load `skills/self-hosted/jeeves-onboarding`. `jeeves skills status` reports such an entry as `stale`, with one line per folder (`skills/general/: …`, `skills/openclaw/: …`, `skills/self-hosted/: …`).

OpenClaw searches an `extraDirs` folder that isn't named `skills` only 2 levels deep, so every shipped skill sits at `skills/<group>/<skill>/` or at most one grouping folder below it. `jeeves skills status` lists skills the same way.

## Skills

- **Renamed:** `aws-ssm-remote-ops` → `jeeves-aws-ssm`, `jeeves-design` → `jeeves-specs`, `jeeves-pr-review` → `jeeves-pull-requests`. Every skill this package ships is named `jeeves-*`.
- **Split:** `jeeves-platform` keeps the platform's architecture, data flow and component interaction; running the `jeeves` CLI on a host (plugins, managed blocks, skills wiring, service discovery, workspace limits) moves to the new `jeeves-cli`.
- **`jeeves-coding`** no longer carries the instance's GitHub bot-identity gate (jeeves-scripts-core's `jeeves-github` does), so every `skills/general/` skill works outside an OpenClaw host.

## Check

- A workspace or Workshop copy of a renamed skill under its old name no longer shadows anything; retire it.
- A consumer that reads a skill by path (`packageSource('@karmaniverous/jeeves', 'skills/…')`) uses `skills/<group>/<new name>/SKILL.md`.
