---
name: jeeves-specs
description: >
  Spec-driven development: need a spec?, version planning, design/dev-plan reviews, decisions, merged-PR integration, release reconciliation.
---

# Specs: Spec-Driven Development

This skill governs deciding **what** to build. The mechanics of building it (code standards, testing, quality gates, PR workflow) are in the `jeeves-coding` skill.

## Do You Need a Spec?

Write a spec when the work:

- crosses services or repos,
- spans several sessions or threads,
- involves design choices worth recording, or
- will be shelved or handed to others.

A small, clear, self-contained outcome needs **no spec**: just do it, under `jeeves-coding`. Design that fits in an issue description or comment goes there. Borderline: ask the developer, and default to no spec.

Before creating a spec, state the trigger in one line (e.g. "Spec: this spans jeeves-server and jeeves-runner and will run over several sessions.").

## What a Spec Is For

- **It memorializes conclusions.** A spec records what the developer and assistant concluded in design discussion (a small fraction of the conversation), not the conversation itself.
- **It is durable over time.** New concerns are integrated consistently with existing decisions, or explicitly supersede them.
- **It is durable across threads.** Every thread reads it first: the section states, Next Version, and Open Questions.
- **It is a source of work, not a product of a ticket** (unless you start from a very high-level ticket). The dev plan is the work list. Open a ticket only for an item not completed synchronously with the dev plan (shelved for later or assigned to someone else), and link it back to its spec section and decisions.
- **One-way rule.** Work executes the design. A design problem found during work goes back into the spec first (an Open Question, or a new decision that supersedes the old one), then the work continues.

## Keeping Specs Lean

- Never fill the template for completeness. Omit sections you don't need; no placeholder stubs.
- No spec per ticket. Specs sit above tickets.
- Record only what shapes future work: decisions, constraints, open questions. Leave out implementation detail the code already states, status chatter, and conversation.
- Routine work touches the spec only to tick dev-plan items.
- Retire a spec whose Next Version has shipped with an empty Backlog and no Open Questions; suggest folding what remains into the README or docs.
- If a spec starts to feel like overhead, say so and propose trimming or retiring it.

## Spec Layouts

- **Single file** (`spec.md`) for small products: Current Version and Next Version are sections of one document. Template: [`references/spec.md`](references/spec.md).
- **Split, versioned** once a single file passes about 600 lines:
  - an **index** (`<product>-spec.md`): a map of the files, their states, and a locked Current Version that points to the shipped docs at the release tag ([`references/spec-index.md`](references/spec-index.md));
  - a permanent **decision log** (`<product>-decisions.md`): spec discipline, context and design principles, overview, Decisions and Open Questions numbered across versions, the Lock Log ([`references/decision-log.md`](references/decision-log.md));
  - one **version file** per version under development (`<product>-v<version>.md`): Theme, Scope, Design, Dev Plan, Release Sequence, Verification; locked at the release gate and moved to `archive/` at reconciliation, unchanged but for its relative links repointed for the new folder and its code links pinned to the release tag ([`references/version.md`](references/version.md)).

  The backlog is the repo's issues. Section states, edit discipline and the Lock Log carry over unchanged; a single file moves to the split layout at a release reconciliation. The guide's _Two Layouts_ has the detail.

## Section States

Every governed section starts with a one-line banner stating its state:

<!-- prettier-ignore -->
```markdown
> 🔒 **Locked.** No edits. Route changes elsewhere (see the spec's Spec Discipline).
> ➕ **Append-only.** Add entries; never modify existing ones.
> ✏️ **Open.** Edit with targeted changes.
```

- **🔒 locked:** no edits, except when a version file moves to `archive/`: its relative links are repointed for the new folder and its code links pinned to the release tag, nothing else.
- **➕ append-only:** add entries, never modify existing ones. Allowed on existing entries: a dev-plan row's Status/Ticket, a "Superseded by" note on a decision, a Resolved or Withdrawn note under an Open Question.
- **✏️ open:** editable.

Only the developer changes a state, and only on explicit instruction. Each change is appended to the spec's Lock Log (date, section, from → to, reason).

Lifecycle: Current Version is locked while Next Version is designed. At release reconciliation it is rewritten once (developer-approved) to match what shipped, then re-locked. Scope and Architecture (split layout: Scope and Design) may lock at the end of Stage 2 if the developer says so. "Frozen" during the release gate means the whole spec is locked.

## Edit Discipline

1. **Targeted edits only.** Change a spec by editing specific passages, never by rewriting the whole file. The only exceptions: creating a spec, and the developer-approved release reconciliation.
2. **Before an edit,** read the banner of the target section. If it is locked, don't edit (except the archive move's link repointing, under _Section States_); use the routing table below.
3. **After an edit,** review the tool's diff. Every change must fall in an open section, or be a pure addition in an append-only section. If anything touched a locked section, undo it and relocate the content, unless it is that archive move's link repointing.

## Where Does This Go?

| You have… | It goes… |
| --- | --- |
| New design or detail | Next Version |
| Shipped behaviour that's wrong | A bug or an Open Question. Never an edit to Current Version |
| A change of mind | A new decision that supersedes the old one |
| Something unresolved | Open Questions (`Q1`, `Q2`, …); the decision that resolves it cites the ID |
| Anything that seems to need a locked section | Stop and ask the developer |

## Evidence and Decisions

- **Code wins.** Back every claim about the code, a dependency or another repo with a read of the source at the relevant ref (the release tag for shipped behaviour), not the changelog or memory. Never leave a checkable fact for later ("the PR will check whether X exists"): check it and state the result.
- **Leads are not evidence.** A subagent's verdict ("looks shipped", "fixed") is checked against the code and the issue's acceptance criteria before it goes into the spec or closes anything.
- **Answers become decisions.** Each answer from the developer becomes a numbered decision quoting them with the date and time. Add a resolution note under the answered question pointing at the decision (`> **Resolved** <date>: → [Decision 37](#decision-37-…)`), or, for a question dropped without a decision, `> **Withdrawn** <date>: <reason>`; never edit the question itself. Superseded or withdrawn entries keep their numbers; never renumber.
- **Design in prose.** A version file states its design in prose, with PlantUML diagrams wherever a flow, state or component layout carries it, not only as decisions and answered questions. Render each diagram and look at it.

## Navigable Spec Files

Specs are read by other agents and people who arrive at one file, so each file stands on its own:

- Every spec file opens with a navigation line under its title linking whichever of these exist: the index, the decision log, the version files, the archive (or previous spec) and the shipped docs. The templates carry one.
- Every mention of a decision, an Open Question, a section, an RFC, a source file or a guide is a link: decisions and questions to their heading anchors, code at the default branch for open versions and at the release tag for archived ones.
- Decisions are headings, so they can be linked; Open Questions are linked by their `Q#`. A "Superseded by" note goes on a line under a decision's heading, never in it: changing the heading text changes its anchor. Use the anchor format of the renderer the spec is read in.
- After an edit, every relative link and anchor resolves.

## Reviews

A design is reviewed with six questions (consistent internally, consistent with the current version, complete against the chat's decisions, a coherent design with diagrams, buildable with no open questions, what's missing), in passes you run yourself until one finds nothing. A dev plan is reviewed only once the requirements are locked, with four (waves that are safe to run as parallel threads, well sequenced, complete, fewest PRs that each fit a context window). The questions, procedure and report format: [`references/reviews.md`](references/reviews.md).

## The Governing Process

The spec-to-code guide bundled with this skill is the governing development process: [`references/spec-to-code-guide.md`](references/spec-to-code-guide.md). Read it before doing design work. It defines the spec format and section states, decision format, the 7-stage lifecycle (high-level design; detailed design & dev plan; implementation; integration & verification; documentation & content; release; release reconciliation), convergence loops and anti-patterns, the release gate passes (the Release gate requires explicit developer approval), and the conversation patterns.

## When to Use

- **Creating a spec:** state the trigger, then start from the template [`references/spec.md`](references/spec.md), keeping only the sections you need.
- **Planning a version:** Stages 1–2 of the guide. Converge on scope, architecture, and decisions, then produce a dependency-ordered dev plan. In a split spec, start a new version file first.
- **Making a design or architecture decision:** append it as a numbered decision, with rationale.
- **Reviewing a design or dev plan:** [`references/reviews.md`](references/reviews.md).
- **A task PR merged, a change added to an executing plan, or regrouping the remaining PRs:** [`references/plan-execution.md`](references/plan-execution.md).
- **Release reconciliation** ("bring the spec into sync with the current version", "reset for the next iteration", closing shipped issues): [`references/release-reconciliation.md`](references/release-reconciliation.md).
- **Onboarding to a project or starting a thread:** read the spec's section states, Next Version, and Open Questions before proposing changes.
- **Asked about the development process:** answer from the guide.

## Design Principles

1. **Iterate on design until convergence.** Summarize requirements, propose an approach, and raise questions BEFORE writing code. If the interface is still being debated, don't implement it.
2. **Services-first architecture.** Core logic lives in services behind ports. Adapters stay thin. Side effects happen at the boundaries.
3. **Open-source first.** Prefer established dependencies over home-grown solutions. Search npm/GitHub before designing anything non-trivial.
4. **Record, don't improvise.** When implementation reveals something the design didn't anticipate, stop, report it, propose options, and record the decision. Don't work around it silently.

## Handoff to Implementation

Stages 3–4 (implementation, integration & verification) and the quality and release gates are carried out under the `jeeves-coding` skill's engineering standards.

The dev plan runs wave by wave. At the start of each wave (and when a new session or environment picks the plan up), decide explicitly whether the environment must run single-threaded (threads share a working tree or other state, or you can't tell) or can run each wave's rows all at once (each thread confirmed isolated, with its own clones), and record which in the Waves block: the guide's Stage 3.
