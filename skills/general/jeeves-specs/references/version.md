---
title: '{package-name} {version} — Version Specification'
version: '{version}'
date: YYYY-MM-DD
status: Pre-version (design)
authors:
  - '{author}'
---

# {package-name} {version}

[Index]({package-name}-spec.md) · [Decision log]({package-name}-decisions.md) · [Archive]({archive-folder-url}) · [Docs]({repo-url}#readme)

<!-- Template notes (delete this comment when creating a version file):
  - One file per version under development ({package-name}-v{version}.md) in
    a split, versioned spec. It holds only what this version changes.
  - Decisions and Open Questions go in the decision log, numbered across
    versions; cite them here by number.
  - At the release gate the whole file is locked; at reconciliation it moves
    to archive/, unchanged but for its relative links (repointed) and
    code links (pinned to the release tag).
  - Frontmatter: `status` is one of Pre-version (design), In progress,
    Complete, Archived. -->

> ✏️ **Open** until the release gate, when the whole file is locked. Sections may lock earlier on the developer's instruction (logged in the decision log's Lock Log).

## Theme

<!-- One paragraph: what this version is for. -->

## Scope

| Change   | Issue    | Design           |
| -------- | -------- | ---------------- |
| {change} | #{issue} | [{n}](#{anchor}) |

Not in this version: {deferred items, with their issues}.

## Design

<!-- What changes, one subsection per change. Only what the code won't make
     obvious: structure, interfaces, data flow, config, compatibility. Cite
     the decisions that shaped each (Decision N). -->

### 1. {change}

## Dev Plan

> ➕ **Append-only.** Add rows; change only a row's Status or Ticket.

<!-- The work list, in dependency order. Footprint: the repo and paths the
     row edits, shared files included, plus any interface it changes.
     Status: todo, done, or dropped (cite the decision). Ticket: only when a
     ticket exists (item shelved or assigned to someone else). -->

| # | Task | Design | Footprint | Depends On | Status | Ticket |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | {task} | 1 | {repo}: {paths}; {interface} | — | todo |  |

### Waves

> ✏️ **Open.** Edit with targeted changes.

<!-- Set at the dev plan review (reviews.md). Rows in one wave run as
     parallel threads; a wave starts when the one before it has merged.
     Notes: a planned rebase on a shared file, or the check that runs after
     the wave. Release and reconciliation are last, each a wave of its own. -->

| Wave | Rows | Notes |
| ---- | ---- | ----- |
| 1    | 1    |       |

## Release Sequence

1. {step}

## Verification

- [ ] {testable assertion}
