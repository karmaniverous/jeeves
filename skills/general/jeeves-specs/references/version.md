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

<!-- The work list, in dependency order. Status: todo, done, or dropped (cite
     the decision). Ticket: only when a ticket exists (item shelved or
     assigned to someone else). -->

| #   | Task   | Design | Depends On | Status | Ticket |
| --- | ------ | ------ | ---------- | ------ | ------ |
| 1   | {task} | 1      | —          | todo   |        |

### Waves

> ✏️ **Open.** Edit with targeted changes.

<!-- Set at the dev plan review (reviews.md). One line per row.
     Rows in one wave run as parallel threads; a wave starts once every row
     of the wave before it is done or dropped. Release, version bumps and
     reconciliation follow the last wave, serially (Release Sequence);
     a row that can only run after the release has `after release` in
     its Wave column.
     A row's footprint: the repo and paths it edits, shared files included,
     plus any interface it changes; for a manual or corpus row, what it
     changes (corpus files, a host, a service).
     Notes: a planned rebase on a shared file, the check that runs after
     the wave, and (on the wave's first line) the single-threaded or
     parallel call made when the wave started. -->

| Wave | Row | Footprint                    | Notes |
| ---- | --- | ---------------------------- | ----- |
| 1    | 1   | {repo}: {paths}; {interface} |       |

## Release Sequence

1. {step}

## Verification

- [ ] {testable assertion}
