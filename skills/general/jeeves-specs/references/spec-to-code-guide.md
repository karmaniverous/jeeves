# Spec-to-Code Development Practice

This document defines how developer and AI assistant collaborate to design, build, and ship software using the spec-driven process. It is the authoritative reference for the iterative development practice used across all Jeeves platform components.

## 1. The Spec Format

A product that needs a spec (see the `jeeves-specs` skill: _Do You Need a Spec?_) has one, usually plain documents in a corpus. It memorializes the conclusions of design discussion (what exists, what's being built, what's been decided) and is read first by every thread that works on the product. It is the source of work items: the dev plan is the work list.

### Two Layouts

- **Single file** (`spec.md`, template [`spec.md`](spec.md)): for small products. Current Version and Next Version are sections of one document.
- **Split, versioned** (templates [`spec-index.md`](spec-index.md), [`decision-log.md`](decision-log.md), [`version.md`](version.md)): once a single file passes about 600 lines. Three kinds of file:
  - **Index** (`<product>-spec.md`): a map of the files, their section states, and a locked **Current Version** that _points_ to the shipped package documentation (README, guides, changelog, skills) at the release tag, with a short capability summary. The shipped docs are updated in every PR and already describe what shipped; a second description of it would drift.
  - **Decision log** (`<product>-decisions.md`, permanent): spec discipline, context and design principles (the box every version must fit), overview, Decisions and Open Questions numbered across versions and never renumbered, superseded documents, and the Lock Log for every file.
  - **Version file** (`<product>-v<version>.md`, one per version under development): Theme, Scope, Design, Dev Plan, Release Sequence, Verification. It holds only what the version changes, and cites Decisions and Open Questions by number. At the release gate it is locked; at reconciliation it moves to `archive/` unchanged but for its relative links repointed for the new folder and its code links pinned to the release tag.

  The backlog is the repo's issues: a version file lists the issues in scope instead of copying them. Section states, edit discipline and the Lock Log are the same in both layouts.

A single file that grows past the threshold moves to the split layout at a release reconciliation (Stage 7), not mid-version.

### Section Reference

The single-file layout's sections. In the split layout, Current Version is the index's pointer; Next Version is the version file; Design Decisions, Open Questions, Superseded Documents and the Lock Log are in the decision log; the Backlog is the repo's issues.

| Section | Purpose | Default state |
| --- | --- | --- |
| **Spec Discipline** | States, edit rules, routing table | 🔒 Locked |
| **Overview** | What it is, what it isn't, boundaries | ✏️ Open (stable after v1) |
| **Vision** | Architecture, component relationships | ✏️ Open (evolves slowly) |
| **Current Version** | What's shipped and working | 🔒 Locked; rewritten only at release reconciliation |
| **Next Version** | Scope, Architecture, Release Sequence, Verification Checklist | ✏️ Open (Scope/Architecture may lock at end of Stage 2; split layout: Scope/Design) |
| ↳ **Design Decisions** | Numbered decisions | ➕ Append-only |
| ↳ **Dev Plan** | The work list | ➕ Append-only (Status/Ticket editable) |
| ↳ **Waves** | Each row's footprint and wave: which rows run as parallel threads | ✏️ Open |
| **Backlog** | Future work candidates | ➕ Append-only between versions |
| **Open Questions** | Unresolved issues (`Q1`, `Q2`, …) | ➕ Append-only (resolve with a note citing the decision, or withdraw with a reason; don't delete) |
| **Superseded Documents** | Historical record | ➕ Append-only |
| **Lock Log** | State changes | ➕ Append-only |

Omit sections a spec doesn't need. Never fill the template for completeness.

### Locking Discipline

The lock lives in the document itself; no tooling is required.

- **Banners.** Every governed section starts with a one-line banner stating its state: 🔒 locked (no edits, except when a version file moves to `archive/`: its relative links are repointed for the new folder and its code links pinned to the release tag, nothing else), ➕ append-only (add entries, never modify existing ones), ✏️ open.
- **Who changes a state.** Only the developer, on explicit instruction. Each change is appended to the Lock Log (date, section, from → to, reason).
- **Lifecycle.** Current Version is locked while Next Version is designed; it reflects reality, not aspirations. At release reconciliation it is rewritten once (developer-approved) to match what shipped, then re-locked. Scope and Architecture (split layout: Scope and Design) may lock at the end of Stage 2 if the developer says so. "Frozen" during the release gate means the whole spec is locked.
- **Edit discipline.** Change a spec only by targeted edits of specific passages, never whole-file rewrites (except creating a spec and the approved reconciliation). Read the target section's banner before editing; review the diff after. If anything touched a locked section (other than the archive move's link repointing), undo it and relocate the content (the skill's _Where Does This Go?_ table says where). A document store's version history (e.g. jeeves-watcher) can help review changes, but is optional.
- **Design Decisions** are append-only. To revise, add a new decision that supersedes the old one and cross-reference both.
- **Dev Plan rows** are never deleted or renumbered; only Status (todo, done, dropped) and Ticket change.

### Decision Format

Decisions are numbered sequentially and never reordered. Keep them compact, with enough context that someone reading six months later understands WHY, not just WHAT:

```markdown
#### Decision N: {Title}

- **Context:** {what forced the choice; "Resolves Q#" if it answers an Open Question}
- **Choice:** {what was decided}
- **Rationale:** {why}
- **Rejected:** {alternatives and why not}
- **Consequences:** {what this commits us to}
```

Key principles:

- **Append-only.** New decisions get the next number. Existing decisions are never edited.
- **Supersession.** If Decision 5 replaces Decision 2, Decision 5 says "Supersedes Decision 2" and Decision 2 gets a note: "Superseded by Decision 5."
- **Rationale is mandatory.** A decision without rationale is just an opinion. Include what was considered and why this path was chosen.

## 2. The 7-Stage Iterative Process

### Stage 1: High-Level Design

**Goal:** Establish scope, architecture, and key design decisions for the next version.

**Activities:**

- Define what's in scope and what's explicitly out
- Draft architecture (package structure, dependency model, key interfaces)
- Record initial design decisions
- Identify open questions

**Output:** A populated Next Version section with Scope, Architecture, initial Decisions, and a skeletal Dev Plan. In the split layout: a new version file (`<product>-v<version>.md`, from the template) with Theme, Scope (the issues in scope, from the repo's backlog) and Design, initial Decisions and Open Questions appended to the decision log, the version file added to the index's map, and a skeletal Dev Plan.

**Who drives:** Developer sets direction; assistant drafts, proposes, and challenges.

### Stage 2: Detailed Design & Dev Plan

**Goal:** Break the architecture into concrete, sequenced tasks with explicit dependencies.

**Activities:**

- Decompose architecture into implementable tasks
- Identify dependencies between tasks (which must complete before which)
- Estimate complexity and sequence for optimal flow
- Resolve open questions that block task definition

Review the design with the six design-review questions until a pass finds nothing; review the dev plan only after the developer locks the requirements, so ask for the lock once the plan is ready for review ([reviews.md](reviews.md)).

**Output:** A complete Dev Plan with numbered tasks and dependency chains, and a Waves block giving each row's footprint; the dev plan review groups the rows into waves. The dev plan is the work list: tickets are not needed for it. Open a ticket only for an item that won't be completed synchronously with the dev plan (shelved for later, or assigned to someone else); record it in the row's Ticket column and link the ticket back to its spec section and decisions.

**Convergence signal:** Every architectural element maps to at least one task. Every task has clear inputs and outputs. No circular dependencies. If the developer says so, Scope and Architecture (split layout: Scope and Design) lock here (logged in the Lock Log); a dev plan review needs this lock.

### Stage 3: Implementation

**Goal:** Execute the dev plan, wave by wave.

**Activities:**

- Work through the waves in order. A wave starts once every row of the wave before it is `done` or `dropped`. A row shelved to a ticket shows `shelved (#<ticket>)` in its Wave column, and every row that depends on it, directly or through another row, moves out with it and shows `shelved with <row>`; when it returns, it and they go into the earliest wave that hasn't started, as for an added row. A dev plan with no Waves block runs one row at a time, in row order.
- At the start of each wave, and again when a new session or another environment picks the plan up, decide whether this environment must run single-threaded. Record the answer and the reason in the Notes of the wave's first line in the Waves block, where the next session reads it. The plan doesn't change with the environment; only how many of a wave's rows run at once does.
  - **Single-threaded** when the threads would share a working tree or any other mutable state: one clone that every thread works in (a Jeeves instance), subagents in the same checkout, one local database or service. Also single-threaded when you can't tell. The wave's rows then run one at a time, in the order the Waves block lists them, and each starts from the merged result of the one before (its PR merged, not just its thread finished).
  - **Parallel** only when you can confirm that each thread gets its own isolated environment, with its own clone of every repo its row touches (for example a cloud agent thread per row). Every row of the wave then starts at once, each on its own branch and PR.
- A thread works inside its row's footprint. A change it needs outside the footprint is a plan change (one-way rule): stop, report it, and correct the row's footprint and move the row, or the row it would collide with, to a later wave before work continues.
- For each task: branch, implement, test, commit, push
- Record any new decisions discovered during implementation (one-way rule: a design problem goes back into the spec as an Open Question or superseding decision before work continues)
- Mark completed tasks `done`

**Workflow per task:**

1. Confirm task scope, footprint and acceptance criteria
2. Create the row's own branch from the current base (never stack it on another row's unmerged branch)
3. Implement, with only the tests `jeeves-coding` calls for
4. Run all quality checks (lint, typecheck, test)
5. Commit with meaningful message referencing the task number
6. Push immediately

Integrating a merged task PR, adding a change to the executing plan, and regrouping the remaining PRs: [plan-execution.md](plan-execution.md).

**Output:** Working code, passing tests, updated Dev Plan.

### Stage 4: Integration & Verification

**Goal:** Verify that the implemented code meets the spec's verification checklist.

**Activities:**

- Run the full verification checklist from the spec
- Fix any failures (new tasks if needed)
- Integration testing across component boundaries
- Performance and edge-case validation

**Output:** All checklist items passing. Any new issues tracked as tasks.

### Stage 5: Documentation & Content

**Goal:** Ensure all documentation reflects the implemented reality.

**Activities:**

- Update README, CHANGELOG, API docs
- Verify that shipped content (skills, prompt rules) reflects new capabilities
- Update spec to reflect any implementation-time decisions
- In the split layout, the shipped docs are what the index's Current Version will point to: they must describe the version completely. When the version is implemented, the version file is frozen (locked whole, logged in the Lock Log) for the release gate.

**Output:** Documentation that matches code. No stale references.

### Stage 6: Release

**Goal:** Ship the version.

**Activities:**

- Final quality gate pass (Stage 4 checklist, all green)
- Version bump (semver)
- Publish to npm (or equivalent)
- Create GitHub release with changelog
- Tag the commit

**Gate:** Developer explicitly approves the release. The assistant prepares but does not execute without approval (Release & Deployment Gate).

### Stage 7: Release Reconciliation

**Goal:** Update the spec to reflect the shipped reality and prepare for the next cycle.

**Activities:**

- Archive the spec as `spec-v{version}.md`
- Rewrite Current Version once, with developer approval, to match what shipped; then re-lock it (Lock Log entry)
- Promote backlog items to the new Next Version (developer's choice)
- Check every answered Open Question has its resolution note citing the decision, and append any that is missing (never strike or delete one)
- Add any new backlog items discovered during implementation
- If the shipped Next Version leaves an empty Backlog and no Open Questions, propose retiring the spec (fold what remains into README/docs)

In the split layout, reconciliation instead:

- Checks the shipped guides, README and skills against the code at the release tag, and files an issue for anything that differs
- Moves the version file to `archive/`, unchanged but for its relative links repointed for the new folder and its code links pinned to the release tag
- Rewrites the index's Current Version pointer once (developer-approved): the release tag, the documentation links and the capability summary; then re-locks it (Lock Log entry)
- Checks every answered Open Question in the decision log has its resolution note, appending any that is missing
- Starts the next version file when the developer names the next version (Stage 1)

A single-file spec past about 600 lines moves to the split layout here: Current Version becomes the index's pointer; Overview, Vision (or other context), Design Decisions, Open Questions, Superseded Documents and the Lock Log move to the decision log with their numbers and states; Backlog entries become issues.

The step-by-step procedure, including a spec several releases behind, small follow-on releases and closing shipped issues: [release-reconciliation.md](release-reconciliation.md).

**Output:** A clean spec ready for the next design cycle, or a retired one.

## 3. Convergence Loop Patterns

Design and implementation are not strictly linear. Within each stage, the developer and assistant iterate until convergence.

### The Basic Loop

```
Developer states intent
  → Assistant proposes design/implementation
    → Developer reviews, challenges, redirects
      → Assistant revises
        → Repeat until convergence
          → Record decision / commit code / move task
```

### Convergence Signals

- **Design convergence:** No more open questions blocking the next stage. All stakeholders agree on the approach.
- **Implementation convergence:** Tests pass, lint clean, typecheck clean, task acceptance criteria met.
- **Spec convergence:** Every implemented feature maps to a spec section. Every spec assertion is verifiable.

### Anti-Patterns

- **Premature implementation:** Writing code before the design is stable. If you're still debating the interface, don't implement it.
- **Spec drift:** Implementing something different from what the spec says without updating the spec. The spec is the contract: if reality diverges, route it into the spec (Next Version, Open Question, or superseding decision) first.
- **Trivial specs:** A spec for work that fits in an issue, a spec per ticket, sections filled for completeness, or implementation detail and status chatter the code or tracker already holds. If a spec feels like overhead, say so and propose trimming or retiring it.
- **Editing locked sections:** Changing Current Version or another locked section, or rewriting a whole spec. Use targeted edits, check the banner first and the diff after, and route locked-section changes elsewhere.
- **Decision avoidance:** Leaving open questions open because they're hard. If a question blocks progress, escalate it — don't work around it.
- **Gold plating:** Adding features not in the current scope. Backlog them. Ship what was planned.

## 4. Release Gate Passes

Before any release, these gates must pass:

### Quality Gate

- [ ] All tests pass
- [ ] Zero lint errors AND zero lint warnings
- [ ] Zero typecheck errors
- [ ] All verification checklist items from the spec pass

### Documentation Gate

- [ ] README reflects current capabilities
- [ ] CHANGELOG updated with all changes
- [ ] API documentation current
- [ ] Breaking changes documented with migration guide

### Spec Gate

- [ ] Dev Plan: every task `done` or `dropped`, except rows whose Wave is `after release`: each of those carries a Ticket, a backlog issue that tracks it once the spec is frozen
- [ ] Open Questions: none blocking this release
- [ ] Verification Checklist: all items checked
- [ ] Design Decisions: no unrecorded decisions from implementation

The spec is frozen (whole spec locked; in the split layout, the version file) from here until reconciliation.

### Release Gate (requires explicit developer approval)

- [ ] Version bumped appropriately (semver)
- [ ] Published to registry
- [ ] GitHub release created
- [ ] Spec archived as `spec-v{version}.md` (split layout: the version file stays locked; it moves to `archive/` at reconciliation)

## 5. Conversation Engine Patterns

The spec-to-code process is a conversation between developer and AI assistant. These patterns describe how that conversation works effectively.

### The Proposal Pattern

The assistant's default mode for design work:

1. **Understand** the developer's intent (ask clarifying questions if ambiguous)
2. **Propose** a concrete design with rationale
3. **Present** trade-offs and alternatives considered
4. **Wait** for feedback before proceeding

Never assume silence is approval. Explicit confirmation before recording decisions or beginning implementation.

### The Checkpoint Pattern

At natural boundaries (end of a stage, completion of a complex task, before a risky action):

1. **Summarize** what was accomplished
2. **State** the current position in the process
3. **Propose** the next step
4. **Confirm** before proceeding

This keeps the developer oriented and prevents runaway work in the wrong direction.

### The Discovery Pattern

When implementation reveals something the design didn't anticipate:

1. **Stop** — don't improvise a solution
2. **Report** what was discovered and why it matters
3. **Propose** options (including "do nothing and backlog it")
4. **Record** the decision if one is made
5. **Continue** with the updated understanding

Discoveries during implementation are normal and valuable. They become design decisions, not silent workarounds.

### The Escalation Pattern

When the assistant hits something it can't resolve:

1. **State** what was attempted
2. **Explain** why it's blocked
3. **Present** the options as understood
4. **Ask** for direction

Never go dark. Never guess. The developer always has more context than the assistant about business priorities, political constraints, and acceptable trade-offs.
