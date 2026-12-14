# Keeping the Spec in Step with an Executing Plan

Stages 3–4 change the spec only in the ways below: a merged task PR is integrated, a change is added to an approved plan, or the remaining PRs are regrouped. The dev plan is append-only, so each change is recorded as new entries, never by rewriting or renumbering existing rows.

## A Task PR Is Merged

Use when the developer says "PR N is merged: review it against the spec and dev plan and integrate the findings".

1. **Confirm the state.** Read the PR's state, merge commit and approved head from GitHub. If it is still open, edit nothing: report what is ready and what the spec is waiting on. Never mark a row merged on someone's word alone.
2. **Read the PR record.** The description, comments and reviews: the implementer's findings for the spec, the owner decisions taken on the PR (with the approval quote and date), and any follow-up issues table.
3. **Read the spec where the task touches it.** The task's row, every row it folds, the verification items naming those tasks, and the design sections those rows cite. Follow the pattern of the previous integration.
4. **Check the code against the spec.** Read the merged diff by area at the default branch, and check the merged tree equals the approved head. Build a traceability list: each requirement → code → test. Done when each folded requirement maps to code and a test, and each spec sentence the PR contradicts is listed.
5. **Sort the findings.**
   - An approved owner decision that fills a gap the spec left open: record it as built (step 6).
   - A spec sentence the built code now contradicts: correct it, if the section is open.
   - Shipped behaviour that is wrong: a bug or an Open Question, never a silent spec edit.
   - An approval with a later follow-up ("keep for now, add X later"): a backlog issue.
   - Each routed, deferred or still-open item: an appended dev-plan row after the last appended row (for example `T12a`), saying where the work went, or stating the decision needed.
6. **Record it.**
   - Task row: status done, the PR link and merge commit, and a short **Built:** note (what was built where the spec left room, owner decisions with links). Folded rows point at the carrying task.
   - Design sections: an **As built** note for each beyond-spec choice, filed under the section whose subject it is; a design change of direction becomes a new numbered decision quoting the developer and the PR.
   - Follow-up issues: each becomes a backlog issue linked from the spec, or, when its whole work is a spec edit, is done by this integration and closed with a comment saying what the spec now says.
   - One Lock Log entry listing every section touched, quoting the developer's instruction with its time.
7. **"Are we ready to release?"** Answer from the dev plan, not the code: CI on the merge commit, the unfinished rows still ahead of the release row in the plan's order, the approvals they need, and any item ticked with an exception that a later task must close.

Put any decision the developer must make last, as numbered questions with a recommendation each.

### Reviewing an Open PR

For "review PR N against the spec and dev plan" on an open PR, or when the developer says "make no changes to the spec": do steps 2–5 only. Read the branch without checking it out (fetch it, then read the diff and files at the remote ref). Deliver the findings, and how you would integrate them, as a separate document.

### PRs Built Outside the Assistant

When the developer builds and reviews a PR elsewhere (another agent reading the spec, for example), don't offer or wait for a pre-merge review. On "PR N is merged": read the PR record, spot-check the main paths in the merged code, record one decision "PR N as built" listing its beyond-spec choices, accepted gaps and open questions, add short as-built notes to the design text with an "amended by" note on each decision it touches, tick the rows, and put each open question to the developer with a recommendation.

## Adding a Change to an Approved, Executing Plan

Use when the developer approves adding a change to a version whose dev plan is approved and in progress.

1. Read the design sections the change touches and the Current Version docs for the same area, so the change is additive.
2. Pick the slot: after the task whose code it builds on, as a lettered row (`T7a`, next free letter). Never insert into, renumber or touch a row in progress.
3. Append a decision: why now, the contract (new fields, errors, which callers must change, that others are unchanged), quoting the developer with the time and where it was said.
4. Append the dev-plan row ("Added after T7 (change of plan)"), listing code, schemas, docs, skills and tests, and a verification item naming it.
5. Update the design prose and every table or header that lists the decisions a section carries.
6. Append a Lock Log entry quoting the developer.
7. Search the spec for the new decision number, row id and field names: each appears everywhere it should. Tell the session implementing the plan where the row sits and whether the current task is affected.

## Regrouping the Remaining PRs

When asked to "minimize the remaining PRs": calibrate PR size from the repo's recent task PRs (additions, deletions, changed files), then group the unfinished rows into the fewest PRs that each still finish in one context window with the `jeeves-pull-requests` passes, keeping dependency order. Append the groups as new rows, point each folded row at its group, keep the old rows as the specification, add a conditional findings PR after the final end-to-end task, and record the request as a decision.
