---
title: '{package-name} — Decision Log'
date: YYYY-MM-DD
authors:
  - '{author}'
---

# {package-name} — Decision Log

[Index]({package-name}-spec.md) · [{next-version}]({package-name}-v{next-version}.md) · [Archive]({archive-folder-url}) · [Docs]({repo-url}#readme)

<!-- Template notes (delete this comment when creating a spec):
  - The permanent part of a split, versioned spec ({package-name}-decisions.md).
    It outlives every version: nothing here is archived.
  - Decisions and Open Questions are numbered across versions and never
    renumbered. A version file cites them by number.
  - Keep only the sections this spec needs. Never leave placeholder stubs. -->

## Spec Discipline

> 🔒 **Locked.** No edits. Route changes elsewhere (see below).

**Files.** The index ({package-name}-spec.md) maps the spec and points to what shipped. This log holds what outlives a version. Each version under development has its own file ({package-name}-v{version}.md), archived at reconciliation, unchanged but for its relative links repointed for the new folder and its code links pinned to the release tag. The backlog is the repo's issues.

**Section states.** Every governed section starts with a banner:

- 🔒 **Locked:** no edits, except when a version file moves to `archive/`: its relative links are repointed for the new folder and its code links pinned to the release tag, nothing else.
- ➕ **Append-only:** add entries; never modify existing ones (except a dev-plan row's Status/Ticket, a "Superseded by" note on a decision, or a Resolved or Withdrawn note under an Open Question).
- ✏️ **Open:** edit with targeted changes.

Only the developer changes a state, on explicit instruction; every change, in any of the spec's files, is appended to this log's Lock Log.

**Editing.** Change the spec only by targeted edits of specific passages, never whole-file rewrites (except creating a file and the developer-approved release reconciliation). Before an edit, read the target section's banner. After an edit, review the diff: every change must be in an open section, or a pure addition in an append-only one. If a locked section changed (other than the archive move's link repointing), undo it and relocate the content.

**Where does this go?**

| You have… | It goes… |
| --- | --- |
| New design or detail | The version file of the version under development |
| A decision, from any version | Decisions, here |
| Shipped behaviour that's wrong | An issue or an Open Question, never an edit to the index's Current Version or an archived version file |
| A change of mind | A new decision superseding the old one |
| Something unresolved | Open Questions (`Q1`, `Q2`, …), here |
| A future candidate | An issue |
| Anything that seems to need a locked section | Stop and ask the developer |

**Release.** At the release gate the version file is locked whole. On green: check the shipped docs against the code at the release tag; move the version file to `archive/`, unchanged but for its relative links repointed for the new folder and its code links pinned to the release tag; rewrite the index's Current Version pointer once (developer-approved) and re-lock it; start the next version file.

## 1. Context

> ✏️ **Open.** Edit with targeted changes.

<!-- Where the product sits: the platform or system around it and what it
     relies on. A diagram (PlantUML recommended) when it helps. -->

## 2. Design Principles

> ✏️ **Open.** Edit with targeted changes.

<!-- The box every version must fit: principles a version cites, or states it
     can't satisfy and asks the developer about. -->

## 3. Overview

> ✏️ **Open.** Edit with targeted changes.

<!-- What it is, what it is not, boundaries. Repo, package, license. -->

## 4. Decisions

> ➕ **Append-only.** Add entries; never modify existing ones.

<!-- Numbered across versions, never renumbered. Each names the version it
     was made in. To revise, append a new decision with "Supersedes
     Decision N" and add "Superseded by Decision M" to the old one. -->

#### Decision 1: {Title} ({version})

- **Context:** {what forced the choice; "Resolves Q#" if it answers an Open Question}
- **Choice:** {what was decided}
- **Rationale:** {why}
- **Rejected:** {alternatives and why not}
- **Consequences:** {what this commits us to}

## 5. Open Questions

> ➕ **Append-only.** Add entries; never modify existing ones (a Resolved or Withdrawn note under a question is allowed).

<!-- IDs never reused across versions. Resolve with a note under the question, citing the decision:
     - **Q1:** {question}
       > **Resolved** {date}: → [Decision N](#decision-n-{slug})
     A question dropped without a decision: > **Withdrawn** {date}: {reason} -->

- **Q1:** {question}

## 6. Superseded Documents

> ➕ **Append-only.** Add entries; never modify existing ones.

| Document | Date | What It Covered |
| -------- | ---- | --------------- |

## Lock Log

> ➕ **Append-only.** Add entries; never modify existing ones.

| Date | File | Section | From → To | Reason |
| ---- | ---- | ------- | --------- | ------ |
