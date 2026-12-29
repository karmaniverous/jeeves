# Keeping the Spec in Step with an Executing Plan

Stages 3–4 change the spec in three ways: a merged task PR is integrated, a change is added to an approved plan, or the remaining PRs are regrouped. The Dev Plan and the decisions are append-only: record each change as new rows and new decisions, and on existing entries change only what the skill's _Section States_ allow (a row's Status or Ticket, a "Superseded by" note under a decision, a Resolved or Withdrawn note under an Open Question). The Lock Log records state changes only.

## A Task PR Is Merged

Use when the developer asks you to review a merged PR against the spec and dev plan and integrate the findings.

1. **Confirm the state.** Read the PR's state, merge commit and approved head from the code host (for example GitHub). If it is still open, edit nothing: report what is ready and what the spec is waiting on. Never mark a row merged on someone's word alone.
2. **Read the PR record.** The description, comments and reviews: the implementer's findings for the spec, the owner decisions taken on the PR (with the approval quote and date), and any follow-up issues.
3. **Read the spec where the task touches it.** The task's row, every row it folds, the verification items naming those tasks, and the design sections those rows cite. Follow the pattern of the previous integration.
4. **Check the code against the spec.** Read the merged diff by area, and check the merged tree equals the approved head. Done when each folded requirement maps to code and to the test that guards it, where it needs one, and each spec sentence the PR contradicts is listed.
5. **Sort the findings.**
   - An approved owner decision that fills a gap the spec left open: an as-built record (step 6).
   - A spec sentence the built code now contradicts: in an open section, correct it; in a locked section of the version under development (for example a Stage 2 lock on Scope and Architecture; split layout: Scope and Design), record it in the as-built decision (step 6) and ask the developer whether to unlock the section. Leave Current Version (the index pointer in the split layout) alone: Stage 7 reconciles it.
   - Shipped behaviour that is wrong: a bug or an Open Question, never a silent spec edit.
   - An approval with a later follow-up ("keep for now, add X later"): a backlog issue.
   - Work routed elsewhere, deferred or still open: an added dev-plan row saying where it went, or stating the decision needed.
6. **Record it.**
   - The task row's Status (done, or "via" the carrying task for each folded row) and Ticket (the PR and merge commit).
   - One decision, "PR N as built", listing the choices made where the spec left room, accepted gaps and open questions, with links to where the owner approved them. A change of design direction gets its own decision quoting the developer and the PR; put "Superseded by" under each decision it replaces.
   - In open design sections, a short **As built** note per subject, linking that decision. In a locked section, the decision alone carries it.
   - Each follow-up issue becomes a backlog issue linked from the spec; one whose whole work is a spec edit is done by this integration: report it as ready to close; when the developer says so, close it with a comment saying what the spec now says.
7. **The wave.** Where the Waves block plans a rebase after this merge, tell the thread whose row rebases. Rows added in step 5 get a footprint and a wave as in _Adding a Change_ below.
8. **"Are we ready to release?"** Answer from the dev plan, not the code: CI on the merge commit, the unfinished rows in the numbered waves (every one must be done or dropped; `after release` rows don't count), the approvals they need, and any item ticked with an exception a later task must close.

Put any decision the developer must make last, as numbered questions with a recommendation each.

### Reviewing an Open PR

For a review of an open PR, or when the developer says to make no changes to the spec: do steps 2–5 without checking the branch out (read the diff and files at the remote ref; step 4 checks the PR head, since there is no merged tree yet). Deliver the findings, and how you would integrate them, as a document beside the spec, linked in your reply.

### PRs Built Elsewhere

When the developer builds and reviews a PR outside this session (for example with another agent reading the spec), don't offer or wait for a pre-merge review. On merge, run steps 1–6 (step 4 spot-checking the main paths).

## A Wave Ends

A wave ends when its last row is marked `done` or `dropped`, whether by a merged PR, a manual step or a drop. Whoever marks that row says that the next wave can start, names its rows, and makes the single-threaded or parallel call for it (the guide's Stage 3).

## Adding a Change to an Approved, Executing Plan

Use when the developer approves adding a change to a version whose dev plan is approved and in progress.

1. Read the design sections the change touches and the Current Version docs for the same area, so the change is additive.
2. Add a lettered row (`7a`, next free letter) directly after the task whose code it builds on. This is an addition, not an edit; never renumber, and never touch a row in progress. Give it a line in the Waves block, with its footprint, in the earliest wave that hasn't started and that its dependencies and footprint allow.
3. Add a decision: why now, the contract (new fields, errors, which callers must change, that others are unchanged), quoting the developer with the time and where it was said.
4. The new row lists code, schemas, docs, skills and any tests it needs; add a verification item naming it.
5. Update the design prose and every list of the decisions a section carries, in open sections only. Read each target section's banner (the skill's _Edit Discipline_): where Scope or Architecture (split layout: Scope or Design) is locked, the new decision carries the change, and the section itself is edited only after the developer unlocks it (a Lock Log entry).
6. Search the spec for the new decision number, row id and field names: each appears everywhere it should. Tell whoever is implementing the plan where the row sits and whether the current task is affected.

## Regrouping the Remaining PRs

When asked to minimize the remaining PRs: calibrate PR size as in [reviews.md](reviews.md) (dev plan question 4), then group the unfinished rows into the fewest PRs that each still fit, keeping dependency order. A group takes rows of one wave only; in the Waves block, replace its rows' lines with the group's, in waves that haven't started only. Add the groups as new rows, set each folded row's Status to its group, keep the old rows as the specification, add a conditional findings PR after the final end-to-end task, and record the request as a decision.
