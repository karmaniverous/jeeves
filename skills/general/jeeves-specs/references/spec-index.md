---
title: '{package-name} — Product Specification'
version: '{current-version}'
next: '{next-version}'
date: YYYY-MM-DD
authors:
  - '{author}'
---

# {package-name} — Product Specification

[Decision log]({package-name}-decisions.md) · [{next-version}]({package-name}-v{next-version}.md) · [Archive]({archive-folder-url}) · [Docs]({repo-url}/blob/v{current-version}/README.md)

<!-- Template notes (delete this comment when creating a spec):
  - The index of a split, versioned spec. Use this layout once a single
    spec.md passes about 600 lines; below that, use spec.md.
  - Three kinds of file: this index ({package-name}-spec.md), the permanent
    decision log ({package-name}-decisions.md, from decision-log.md) and one
    version file per version under development ({package-name}-v{version}.md,
    from version.md). Shipped version files move to archive/, unchanged but for
    relative links (repointed) and code links (pinned to the release tag).
  - The backlog is the repo's issues. Nothing here copies them.
  - Keep it short: a map, the section states and a pointer. -->

## Map

> ✏️ **Open.** Edit with targeted changes.

| File | Holds | State |
| --- | --- | --- |
| [{package-name}-decisions.md]({package-name}-decisions.md) | Spec discipline, context, overview, Decisions, Open Questions, Lock Log | Per section (see its banners) |
| [{package-name}-v{next-version}.md]({package-name}-v{next-version}.md) | The version under development: Theme, Scope, Design, Dev Plan, Release Sequence, Verification | ✏️ Open until the release gate |
| [archive/]({archive-folder-url}) | Shipped version files, unchanged but for their links | 🔒 Locked |
| [Issues]({repo-url}/issues) | The backlog | — |

## Current Version: {current-version}

> 🔒 **Locked.** No edits. Rewritten only at release reconciliation.

<!-- A pointer, not a design: the shipped package documentation already
     describes what shipped, and a second description drifts from it. -->

Shipped as [{current-version}]({repo-url}/releases/tag/v{current-version}). What it does is described by the package documentation at that tag:

- [README]({repo-url}/blob/v{current-version}/README.md)
- [Guides]({repo-url}/tree/v{current-version}/guides)
- [CHANGELOG]({repo-url}/blob/v{current-version}/CHANGELOG.md)
- [Skills]({repo-url}/tree/v{current-version}/skills) (if it ships any)

In brief:

- {capability, one line each}

Its design is in [archive/{package-name}-v{current-version}.md](archive/{package-name}-v{current-version}.md).
